import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { initializeApp, getApps, getApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

interface AppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  apiKey?: string;
}

const DEFAULT_APPLET_CONFIG: AppletConfig = {
  projectId: 'gen-lang-client-0490705434',
  firestoreDatabaseId: 'ai-studio-c9f893fb-a436-4c2b-9795-fc61f74fe7bf',
  storageBucket: 'gen-lang-client-0490705434.firebasestorage.app',
};

const ADMIN_EMAIL_NORMALIZED = (
  process.env.VITE_ADMIN_EMAIL ||
  process.env.ADMIN_EMAIL ||
  'pagefy01@gmail.com'
)
  .trim()
  .toLowerCase();

const STARTER_SAMPLE_IDS = new Set([
  'financas-mocambique',
  'negocios-maputo',
  'cozinha-mocambicana',
]);

function loadAppletConfig(): AppletConfig {
  let fileCfg: Partial<AppletConfig> = {};

  try {
    const require = createRequire(import.meta.url);
    fileCfg = require('../firebase-applet-config.json') as Partial<AppletConfig>;
  } catch {
    const candidates = [
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
      new URL('../firebase-applet-config.json', import.meta.url).pathname,
      new URL('../../firebase-applet-config.json', import.meta.url).pathname,
    ];
    for (const cfgPath of candidates) {
      if (cfgPath && fs.existsSync(cfgPath)) {
        try {
          fileCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<AppletConfig>;
          break;
        } catch {
          // Continua para próxima alternativa
        }
      }
    }
  }

  const projectId =
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    fileCfg.projectId ||
    DEFAULT_APPLET_CONFIG.projectId;

  const defaultDbForProject =
    projectId === (fileCfg.projectId || DEFAULT_APPLET_CONFIG.projectId)
      ? fileCfg.firestoreDatabaseId || DEFAULT_APPLET_CONFIG.firestoreDatabaseId
      : '(default)';

  return {
    projectId,
    firestoreDatabaseId:
      process.env.FIREBASE_FIRESTORE_DATABASE_ID ||
      process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
      defaultDbForProject ||
      '(default)',
    storageBucket:
      process.env.FIREBASE_STORAGE_BUCKET ||
      process.env.VITE_FIREBASE_STORAGE_BUCKET ||
      fileCfg.storageBucket ||
      DEFAULT_APPLET_CONFIG.storageBucket ||
      '',
    apiKey:
      process.env.FIREBASE_API_KEY ||
      process.env.VITE_FIREBASE_API_KEY ||
      fileCfg.apiKey ||
      '',
  };
}

const resolvedCfg = loadAppletConfig();
const projectId = resolvedCfg.projectId;
const firestoreDbId = resolvedCfg.firestoreDatabaseId || '(default)';
const storageBucket = resolvedCfg.storageBucket || '';
const firebaseApiKey = resolvedCfg.apiKey || '';

const hasServiceAccount = Boolean(
  process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY && projectId
);

function getAdminApp() {
  if (getApps().length) return getApp();
  if (hasServiceAccount) {
    return initializeApp({
      credential: cert({
        projectId,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
      }),
      storageBucket: storageBucket || undefined,
    });
  }
  return initializeApp({ projectId: projectId || DEFAULT_APPLET_CONFIG.projectId });
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface AuthorizedReaderContext {
  uid: string;
  email: string;
  isAdmin: boolean;
  isAdminPreview: boolean;
  idToken: string;
  ebookId: string;
  ebook: {
    title: string;
    author: string;
    description: string;
    niche: string;
    filePath: string;
    fileType: 'pdf' | 'epub';
  };
}

interface VerifiedTokenPayload {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseToken(idToken: string): Promise<VerifiedTokenPayload> {
  try {
    const adminApp = getAdminApp();
    const decoded = await getAuth(adminApp).verifyIdToken(idToken);
    return {
      uid: decoded.uid,
      email: decoded.email || decoded.uid,
      emailVerified: Boolean(decoded.email_verified),
    };
  } catch (adminErr) {
    const code = (adminErr as { code?: string })?.code || '';
    if (code === 'auth/id-token-expired' || code === 'auth/id-token-revoked') {
      throw new HttpError(401, 'Sessão inválida ou expirada. Inicia sessão novamente.');
    }

    // Fallback via Identity Toolkit caso o projectId/certificado falhe no ambiente serverless
    if (firebaseApiKey) {
      const lookupRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
          firebaseApiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      if (lookupRes.ok) {
        const lookupData = (await lookupRes.json()) as {
          users?: Array<{
            localId?: string;
            email?: string;
            emailVerified?: boolean;
          }>;
        };
        const u = lookupData.users?.[0];
        if (u?.localId) {
          return {
            uid: u.localId,
            email: u.email || u.localId,
            emailVerified: Boolean(u.emailVerified),
          };
        }
      }
    }

    throw new HttpError(401, 'Sessão inválida ou expirada. Inicia sessão novamente.');
  }
}

interface FirestoreRestDoc {
  fields?: Record<
    string,
    {
      stringValue?: string;
      integerValue?: string;
      doubleValue?: number;
      booleanValue?: boolean;
    }
  >;
}

async function fetchFirestoreDocViaUserToken(
  docPath: string,
  idToken: string
): Promise<FirestoreRestDoc | null> {
  const dbSegment = encodeURIComponent(firestoreDbId || '(default)');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${dbSegment}/documents/${docPath}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (res.status === 404 || res.status === 403) {
    return null;
  }
  if (!res.ok) {
    throw new HttpError(502, 'Erro ao consultar autorização no Firestore.');
  }
  return (await res.json()) as FirestoreRestDoc;
}

async function queryActiveEntitlementViaUserToken(
  uid: string,
  ebookId: string,
  idToken: string
): Promise<boolean> {
  const dbSegment = encodeURIComponent(firestoreDbId || '(default)');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${dbSegment}/documents:runQuery`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'entitlements' }],
        where: {
          compositeFilter: {
            op: 'AND',
            filters: [
              {
                fieldFilter: {
                  field: { fieldPath: 'userId' },
                  op: 'EQUAL',
                  value: { stringValue: uid },
                },
              },
              {
                fieldFilter: {
                  field: { fieldPath: 'ebookId' },
                  op: 'EQUAL',
                  value: { stringValue: ebookId },
                },
              },
              {
                fieldFilter: {
                  field: { fieldPath: 'status' },
                  op: 'EQUAL',
                  value: { stringValue: 'active' },
                },
              },
            ],
          },
        },
        limit: 1,
      },
    }),
  });
  if (!res.ok) return false;
  const rows = (await res.json()) as Array<{ document?: FirestoreRestDoc }>;
  return rows.some((r) => Boolean(r.document?.fields));
}

export async function authorizeReaderRequest(
  authHeader: string | undefined,
  ebookId: string
): Promise<AuthorizedReaderContext> {
  if (!ebookId || !/^[a-zA-Z0-9_\-]+$/.test(ebookId)) {
    throw new HttpError(400, 'Identificador de e-book inválido.');
  }
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new HttpError(401, 'Autenticação obrigatória para aceder ao conteúdo.');
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    throw new HttpError(401, 'Token de sessão ausente.');
  }

  const verified = await verifyFirebaseToken(idToken);

  if (!verified.emailVerified) {
    throw new HttpError(
      403,
      'Confirma o teu email antes de abrir o leitor Pagefy.'
    );
  }

  const uid = verified.uid;
  const email = verified.email;
  const isAdmin = email.trim().toLowerCase() === ADMIN_EMAIL_NORMALIZED;
  const entDocId = `${uid}_${ebookId}`;

  if (hasServiceAccount) {
    const adminApp = getAdminApp();
    const db =
      firestoreDbId && firestoreDbId !== '(default)'
        ? getFirestore(adminApp, firestoreDbId)
        : getFirestore(adminApp);

    let hasPurchasedEntitlement = false;
    const entSnap = await db.collection('entitlements').doc(entDocId).get();
    if (entSnap.exists) {
      if (entSnap.data()?.status === 'active') {
        hasPurchasedEntitlement = true;
      } else if (!isAdmin) {
        throw new HttpError(
          403,
          'O teu direito de leitura não está activo ou foi revogado.'
        );
      }
    } else {
      const qSnap = await db
        .collection('entitlements')
        .where('userId', '==', uid)
        .where('ebookId', '==', ebookId)
        .where('status', '==', 'active')
        .limit(1)
        .get();
      if (!qSnap.empty) {
        hasPurchasedEntitlement = true;
      } else if (!isAdmin) {
        throw new HttpError(
          403,
          'O teu direito de leitura não está activo ou foi revogado.'
        );
      }
    }

    const ebookSnap = await db.collection('ebooks').doc(ebookId).get();
    if (!ebookSnap.exists) {
      throw new HttpError(404, 'E-book não encontrado.');
    }
    const d = ebookSnap.data()!;
    return {
      uid,
      email,
      isAdmin,
      isAdminPreview: isAdmin && !hasPurchasedEntitlement,
      idToken,
      ebookId,
      ebook: {
        title: String(d.title || 'E-book Pagefy'),
        author: String(d.author || 'Autor Pagefy'),
        description: String(d.description || ''),
        niche: String(d.niche || 'Geral'),
        filePath: String(d.filePath || ''),
        fileType: d.fileType === 'epub' ? 'epub' : 'pdf',
      },
    };
  }

  // Fallback seguro usando o token Firebase verificado do próprio utilizador via Firestore REST
  let hasPurchasedEntitlement = false;
  const entDoc = await fetchFirestoreDocViaUserToken(
    `entitlements/${entDocId}`,
    idToken
  );
  const entStatus = entDoc?.fields?.status?.stringValue;
  if (entDoc) {
    if (entStatus === 'active') {
      hasPurchasedEntitlement = true;
    } else if (!isAdmin) {
      throw new HttpError(
        403,
        'O teu direito de leitura não está activo ou foi revogado.'
      );
    }
  } else {
    const hasQueryAccess = await queryActiveEntitlementViaUserToken(
      uid,
      ebookId,
      idToken
    );
    if (hasQueryAccess) {
      hasPurchasedEntitlement = true;
    } else if (!isAdmin) {
      throw new HttpError(
        403,
        'O teu direito de leitura não está activo ou foi revogado.'
      );
    }
  }

  const ebookDoc = await fetchFirestoreDocViaUserToken(
    `ebooks/${ebookId}`,
    idToken
  );
  if (!ebookDoc?.fields) {
    throw new HttpError(404, 'E-book não encontrado.');
  }
  const f = ebookDoc.fields;
  return {
    uid,
    email,
    isAdmin,
    isAdminPreview: isAdmin && !hasPurchasedEntitlement,
    idToken,
    ebookId,
    ebook: {
      title: f.title?.stringValue || 'E-book Pagefy',
      author: f.author?.stringValue || 'Autor Pagefy',
      description: f.description?.stringValue || '',
      niche: f.niche?.stringValue || 'Geral',
      filePath: f.filePath?.stringValue || '',
      fileType: f.fileType?.stringValue === 'epub' ? 'epub' : 'pdf',
    },
  };
}

// Cache em memória no servidor para PDFs/EPUBs gerados ou descarregados
const bufferCache = new Map<string, { buf: Buffer; at: number }>();

async function tryDownloadFromFirestoreChunks(
  ctx: AuthorizedReaderContext
): Promise<Buffer | null> {
  const chunkId = (index: number) => `chunk_${String(index).padStart(4, '0')}`;

  if (hasServiceAccount) {
    try {
      const adminApp = getAdminApp();
      const db =
        firestoreDbId && firestoreDbId !== '(default)'
          ? getFirestore(adminApp, firestoreDbId)
          : getFirestore(adminApp);

      const manifestSnap = await db.collection('ebookFiles').doc(ctx.ebookId).get();
      if (!manifestSnap.exists) return null;
      const chunkCount = Number(manifestSnap.data()?.chunkCount || 0);
      if (chunkCount <= 0 || chunkCount > 100) return null;

      const partBuffers: Buffer[] = [];
      for (let start = 0; start < chunkCount; start += 6) {
        const end = Math.min(chunkCount, start + 6);
        const snaps = await Promise.all(
          Array.from({ length: end - start }, (_, k) =>
            db
              .collection('ebookFiles')
              .doc(ctx.ebookId)
              .collection('chunks')
              .doc(chunkId(start + k))
              .get()
          )
        );
        for (const snap of snaps) {
          const b64 = snap.data()?.data;
          if (typeof b64 !== 'string' || !b64) {
            return null;
          }
          partBuffers.push(Buffer.from(b64, 'base64'));
        }
      }
      return Buffer.concat(partBuffers);
    } catch {
      return null;
    }
  }

  // Sem Service Account: usa o token Firebase validado do próprio leitor via Firestore REST
  try {
    const manifestDoc = await fetchFirestoreDocViaUserToken(
      `ebookFiles/${ctx.ebookId}`,
      ctx.idToken
    );
    const chunkCountRaw = manifestDoc?.fields?.chunkCount?.integerValue;
    const chunkCount = Number(chunkCountRaw || 0);
    if (!manifestDoc?.fields || chunkCount <= 0 || chunkCount > 100) {
      return null;
    }

    const partBuffers: Buffer[] = [];
    for (let start = 0; start < chunkCount; start += 6) {
      const end = Math.min(chunkCount, start + 6);
      const docs = await Promise.all(
        Array.from({ length: end - start }, (_, k) =>
          fetchFirestoreDocViaUserToken(
            `ebookFiles/${ctx.ebookId}/chunks/${chunkId(start + k)}`,
            ctx.idToken
          )
        )
      );
      for (const docItem of docs) {
        const b64 = docItem?.fields?.data?.stringValue;
        if (!b64) {
          return null;
        }
        partBuffers.push(Buffer.from(b64, 'base64'));
      }
    }
    return Buffer.concat(partBuffers);
  } catch {
    return null;
  }
}

async function tryDownloadFromStorage(ctx: AuthorizedReaderContext): Promise<Buffer | null> {
  const filePath = ctx.ebook.filePath;
  if (!storageBucket || !filePath) return null;

  if (hasServiceAccount) {
    try {
      const adminApp = getAdminApp();
      const bucket = getStorage(adminApp).bucket(storageBucket);
      const [exists] = await bucket.file(filePath).exists();
      if (!exists) return null;
      const [contents] = await bucket.file(filePath).download();
      return contents;
    } catch {
      return null;
    }
  }

  // Caso o administrador esteja a abrir em ambiente sem Service Account, tenta via REST autenticado
  if (ctx.isAdmin && ctx.idToken) {
    try {
      const url = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(
        storageBucket
      )}/o/${encodeURIComponent(filePath)}?alt=media`;
      const res = await fetch(url, {
        headers: { Authorization: `Firebase ${ctx.idToken}` },
      });
      if (res.ok) {
        const arr = await res.arrayBuffer();
        return Buffer.from(arr);
      }
    } catch {
      return null;
    }
  }

  return null;
}

function getBookChapters(ctx: AuthorizedReaderContext): { title: string; paragraphs: string[] }[] {
  if (ctx.ebookId === 'financas-mocambique') {
    return [
      {
        title: 'Capítulo 1: A Realidade Financeira em Meticais',
        paragraphs: [
          'Gerir o dinheiro em Moçambique exige olhar para a realidade dos nossos rendimentos, para os custos sazonais e para a importância de separar as despesas essenciais dos compromissos sociais.',
          'O primeiro passo para sair do aperto mensal não é ganhar o dobro, mas ganhar clareza sobre para onde vai cada metical nas primeiras 72 horas após receber o salário ou o pagamento de clientes.',
          'Ao registar durante 30 dias todas as saídas em M-Pesa, e-Mola, conta bancária e numerário, quase todos os leitores descobrem fugas invisíveis que representam entre 15% e 25% do rendimento mensal.',
        ],
      },
      {
        title: 'Capítulo 2: O Orçamento 50-30-20 Adaptado',
        paragraphs: [
          'A regra clássica precisa de adaptação ao contexto moçambicano: necessidades essenciais (renda, energia, água, transporte, alimentação base), compromissos e lazer, e construção de reserva e investimento.',
          'Mesmo que hoje só consigas poupar 5% do teu rendimento mensal numa conta separada, o hábito de transferir esse valor logo no dia em que recebes protege o teu futuro antes de o mês consumir tudo.',
          'Automatizar ou calendarizar uma transferência fixa para uma carteira dedicada evita decisões emocionais a meio do mês.',
        ],
      },
      {
        title: 'Capítulo 3: Fundo de Emergência em MZN',
        paragraphs: [
          'Imprevistos acontecem: uma avaria na viatura, despesas de saúde ou atrasos de clientes. Sem um fundo de emergência equivalente a 3 a 6 meses de custos fixos, qualquer contratempo empurra para dívidas caras.',
          'Constrói a tua reserva por patamares: primeiro 10.000 MZN, depois um mês completo de despesas fixas, e assim sucessivamente até atingires tranquilidade financeira.',
        ],
      },
      {
        title: 'Capítulo 4: Evitar Armadilhas de Crédito',
        paragraphs: [
          'Empréstimos informais e créditos de consumo com taxas mensais elevadas destroem a capacidade de poupança. Antes de assumir qualquer prestação, calcula o custo total pago no fim do prazo.',
          'Se já tens dívidas, aplica o método bola de neve ou avalanche: ataca primeiro a dívida com maior juro ou menor saldo enquanto manténs o pagamento mínimo das restantes.',
        ],
      },
      {
        title: 'Capítulo 5: Multiplicar Rendimento e Investir',
        paragraphs: [
          'Depois de estabilizar o orçamento e formar a reserva, o passo seguinte é aumentar a margem através de competências valorizadas, pequenos negócios digitais ou investimentos produtivos.',
          'Reinveste os primeiros lucros na melhoria do teu serviço ou em instrumentos de baixo risco antes de diversificar para activos de médio e longo prazo.',
        ],
      },
      {
        title: 'Capítulo 6: Plano de Acção para 90 Dias',
        paragraphs: [
          'Semana 1 a 2: diagnóstico completo das contas e corte imediato de subscrições e gastos supérfluos. Semana 3 a 6: abertura da reserva separada e negociação de dívidas.',
          'Semana 7 a 12: criação de uma fonte complementar de rendimento e revisão mensal do orçamento no último domingo de cada mês.',
        ],
      },
    ];
  }

  if (ctx.ebookId === 'negocios-maputo') {
    return [
      {
        title: 'Capítulo 1: Oportunidades Digitais em Moçambique',
        paragraphs: [
          'O crescimento do acesso móvel e das carteiras digitais como M-Pesa e e-Mola transformou a forma como se vende em Maputo, Matola, Beira, Nampula e em todas as províncias.',
          'Hoje um empreendedor consegue validar um produto ou serviço digital em menos de uma semana sem precisar de loja física nem investimentos pesados em inventário.',
        ],
      },
      {
        title: 'Capítulo 2: Oferta Clara e Proposta de Valor',
        paragraphs: [
          'Clientes não compram descrições genéricas; compram a solução para um problema concreto. Define com precisão quem é o teu cliente, qual é a dor principal e que resultado entregas.',
          'Uma página limpa com preço transparente em MZN, garantia explícita e canal directo de atendimento multiplica a confiança de quem compra pela primeira vez.',
        ],
      },
      {
        title: 'Capítulo 3: Vendas pelo WhatsApp sem Improviso',
        paragraphs: [
          'O WhatsApp é o balcão comercial número um em Moçambique. Para escalar sem caos, usa códigos curtos por pedido, mensagens pré-preenchidas e confirmação estruturada de pagamento.',
          'Regista cada transacção com método, valor e referência para evitar erros e duplicações quando o volume de pedidos cresce.',
        ],
      },
      {
        title: 'Capítulo 4: Confiança, Garantia e Fidelização',
        paragraphs: [
          'Oferecer uma garantia transparente de 7 dias reduz o receio inicial e demonstra segurança na qualidade do teu produto digital.',
          'Clientes bem atendidos recomendam naturalmente o teu trabalho e regressam para adquirir novos títulos e soluções.',
        ],
      },
    ];
  }

  if (ctx.ebookId === 'cozinha-mocambicana') {
    return [
      {
        title: 'Capítulo 1: A Despensa Moçambicana Contemporânea',
        paragraphs: [
          'A cozinha moçambicana nasce do encontro entre ingredientes da terra e especiarias trazidas pelo Índico: coco fresco, amendoim torrado, folhas de mandioca, limão, malagueta piri-piri e coentros.',
          'Dominar a preparação da base — um refogado lento de cebola, alho e tomate maduro com leite de coco extraído na hora — eleva qualquer prato do quotidiano.',
        ],
      },
      {
        title: 'Capítulo 2: Camarão à Moçambicana com Piri-Piri',
        paragraphs: [
          'Selecciona camarão tigre ou médio com casca para preservar o sabor. Marina por 20 minutos com alho picado, sumo de limão fresco, piri-piri moído e azeite.',
          'Salteia em lume forte durante 3 minutos de cada lado e finaliza com manteiga e coentros picados, servindo imediatamente com arroz solto de coco.',
        ],
      },
      {
        title: 'Capítulo 3: Matapa Cremosa e Caril da Costa',
        paragraphs: [
          'Para uma matapa equilibrada, pilar ou triturar bem as folhas tenras antes de cozer longamente até perderem qualquer amargor, juntando amendoim torrado moído e leite de coco espesso.',
          'O contraste entre a cremosidade do amendoim e o frescor do marisco cria um dos pratos mais emblemáticos da nossa gastronomia.',
        ],
      },
      {
        title: 'Capítulo 4: Frango à Zambeziana e Sobremesas',
        paragraphs: [
          'Marinar o frango de véspera em leite de coco, alho, limão e malagueta garante carne tenra na brasa e pele dourada e aromática.',
          'Para encerrar a refeição, experimenta doce de coco queimado com raspa de lima ou bolo húmido de mandioca com mel silvestre.',
        ],
      },
    ];
  }

  return [
    {
      title: 'Capítulo 1: Introdução',
      paragraphs: [
        ctx.ebook.description ||
          `Bem-vindo à edição digital de "${ctx.ebook.title}", por ${ctx.ebook.author}.`,
        'Este documento está protegido e associado à tua conta pessoal Pagefy. Podes retomar a leitura em qualquer dispositivo com acesso à internet.',
      ],
    },
    {
      title: 'Capítulo 2: Fundamentos Práticos',
      paragraphs: [
        'Cada capítulo foi estruturado para leitura confortável tanto no telemóvel como no tablet ou computador.',
        'Adiciona marcadores nas passagens mais importantes para regressar rapidamente quando precisares de consultar ideias-chave.',
      ],
    },
    {
      title: 'Capítulo 3: Próximos Passos',
      paragraphs: [
        'Aplica os conceitos no teu dia-a-dia e regista a tua avaliação verificada na página do e-book para ajudar outros leitores em Moçambique.',
      ],
    },
  ];
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > maxChars) {
      if (current) lines.push(current);
      current = w;
    } else {
      current = (current + ' ' + w).trim();
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function generateSamplePdfBuffer(ctx: AuthorizedReaderContext): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const coverPage = pdfDoc.addPage([595, 842]);
  coverPage.drawRectangle({
    x: 0,
    y: 0,
    width: 595,
    height: 842,
    color: rgb(0.96, 0.97, 0.99),
  });
  coverPage.drawRectangle({
    x: 0,
    y: 710,
    width: 595,
    height: 132,
    color: rgb(0, 0.42, 0.6),
  });
  coverPage.drawText('PAGEFY MOÇAMBIQUE · EDIÇÃO DIGITAL', {
    x: 54,
    y: 765,
    size: 11,
    font: fontBold,
    color: rgb(0.92, 0.97, 0.99),
  });

  const titleLines = wrapText(ctx.ebook.title, 34);
  let ty = 610;
  for (const line of titleLines) {
    coverPage.drawText(line, {
      x: 54,
      y: ty,
      size: 24,
      font: fontBold,
      color: rgb(0.08, 0.15, 0.21),
    });
    ty -= 32;
  }

  coverPage.drawText(`Autor: ${ctx.ebook.author}`, {
    x: 54,
    y: ty - 16,
    size: 14,
    font: fontRegular,
    color: rgb(0.32, 0.4, 0.46),
  });

  coverPage.drawText(`Nicho: ${ctx.ebook.niche}`, {
    x: 54,
    y: ty - 40,
    size: 12,
    font: fontRegular,
    color: rgb(0.32, 0.4, 0.46),
  });

  coverPage.drawText('Licença pessoal de leitura associada à conta Pagefy.', {
    x: 54,
    y: 90,
    size: 10,
    font: fontRegular,
    color: rgb(0.32, 0.4, 0.46),
  });

  const chapters = getBookChapters(ctx);
  let pageCounter = 2;
  for (const ch of chapters) {
    for (let part = 0; part < 2; part++) {
      const page = pdfDoc.addPage([595, 842]);
      page.drawText(part === 0 ? ch.title : `${ch.title} (continuação)`, {
        x: 54,
        y: 770,
        size: 16,
        font: fontBold,
        color: rgb(0, 0.42, 0.6),
      });

      let y = 725;
      const sourceParagraphs =
        part === 0
          ? ch.paragraphs
          : [
              ...ch.paragraphs.map((p) => `Aplicação prática: ${p}`),
              'Resumo do capítulo: aplica estes passos de forma consistente e acompanha o progresso na tua conta Pagefy.',
            ];

      for (const para of sourceParagraphs) {
        const lines = wrapText(para, 72);
        for (const l of lines) {
          if (y < 90) break;
          page.drawText(l, {
            x: 54,
            y,
            size: 11.5,
            font: fontRegular,
            color: rgb(0.08, 0.15, 0.21),
          });
          y -= 18;
        }
        y -= 12;
      }

      page.drawText(`${ctx.ebook.title} — Página ${pageCounter}`, {
        x: 54,
        y: 44,
        size: 9.5,
        font: fontRegular,
        color: rgb(0.47, 0.54, 0.6),
      });
      pageCounter++;
    }
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function generateSampleEpubBuffer(ctx: AuthorizedReaderContext): Promise<Buffer> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  const chapters = getBookChapters(ctx);
  const manifestItems = chapters
    .map(
      (_, i) =>
        `<item id="ch${i + 1}" href="chapter${i + 1}.xhtml" media-type="application/xhtml+xml"/>`
    )
    .join('\n    ');
  const spineItems = chapters
    .map((_, i) => `<itemref idref="ch${i + 1}"/>`)
    .join('\n    ');
  const navPoints = chapters
    .map(
      (ch, i) => `<navPoint id="navPoint-${i + 1}" playOrder="${i + 1}">
      <navLabel><text>${escapeXml(ch.title)}</text></navLabel>
      <content src="chapter${i + 1}.xhtml"/>
    </navPoint>`
    )
    .join('\n    ');

  const navLis = chapters
    .map(
      (ch, i) => `<li><a href="chapter${i + 1}.xhtml">${escapeXml(ch.title)}</a></li>`
    )
    .join('\n      ');

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="BookId">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="BookId">pagefy-${escapeXml(ctx.ebookId)}</dc:identifier>
    <dc:title>${escapeXml(ctx.ebook.title)}</dc:title>
    <dc:creator>${escapeXml(ctx.ebook.author)}</dc:creator>
    <dc:language>pt</dc:language>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    ${manifestItems}
  </manifest>
  <spine toc="ncx">
    ${spineItems}
  </spine>
</package>`
  );

  zip.file(
    'OEBPS/toc.ncx',
    `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head><meta name="dtb:uid" content="pagefy-${escapeXml(ctx.ebookId)}"/></head>
  <docTitle><text>${escapeXml(ctx.ebook.title)}</text></docTitle>
  <navMap>
    ${navPoints}
  </navMap>
</ncx>`
  );

  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="pt">
<head><title>Índice</title></head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Índice</h1>
    <ol>
      ${navLis}
    </ol>
  </nav>
</body>
</html>`
  );

  chapters.forEach((ch, idx) => {
    const bodyHtml = ch.paragraphs
      .map((p) => `<p>${escapeXml(p)}</p>`)
      .join('\n    ');
    const extraPractice = ch.paragraphs
      .map((p) => `<p><strong>Nota prática:</strong> ${escapeXml(p)}</p>`)
      .join('\n    ');

    zip.file(
      `OEBPS/chapter${idx + 1}.xhtml`,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="pt">
<head><title>${escapeXml(ch.title)}</title></head>
<body>
  <section>
    <h1>${escapeXml(ch.title)}</h1>
    ${bodyHtml}
    <h2>Aplicação no dia-a-dia</h2>
    ${extraPractice}
  </section>
</body>
</html>`
    );
  });

  return zip.generateAsync({ type: 'nodebuffer' });
}

async function getEbookBuffer(ctx: AuthorizedReaderContext): Promise<Buffer> {
  const cacheKey = `${ctx.ebookId}:${ctx.ebook.filePath}:${ctx.ebook.fileType}`;
  const cached = bufferCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) {
    return cached.buf;
  }

  const fromFirestore = await tryDownloadFromFirestoreChunks(ctx);
  if (fromFirestore) {
    bufferCache.set(cacheKey, { buf: fromFirestore, at: Date.now() });
    return fromFirestore;
  }

  const fromStorage = await tryDownloadFromStorage(ctx);
  if (fromStorage) {
    bufferCache.set(cacheKey, { buf: fromStorage, at: Date.now() });
    return fromStorage;
  }

  // Apenas os 3 e-books de demonstração iniciais geram texto de amostra; e-books reais nunca são substituídos
  if (STARTER_SAMPLE_IDS.has(ctx.ebookId)) {
    const sampleBuf =
      ctx.ebook.fileType === 'epub'
        ? await generateSampleEpubBuffer(ctx)
        : await generateSamplePdfBuffer(ctx);
    bufferCache.set(cacheKey, { buf: sampleBuf, at: Date.now() });
    return sampleBuf;
  }

  throw new HttpError(
    404,
    'O ficheiro original deste e-book ainda não foi enviado para a nuvem pelo administrador.'
  );
}

export async function getPdfInfoForReader(
  authHeader: string | undefined,
  ebookId: string
) {
  const ctx = await authorizeReaderRequest(authHeader, ebookId);
  const fullBuf = await getEbookBuffer(ctx);
  const pdfDoc = await PDFDocument.load(fullBuf, { ignoreEncryption: true });
  return {
    totalPages: pdfDoc.getPageCount(),
    title: ctx.ebook.title,
    author: ctx.ebook.author,
    watermarkLabel: ctx.email,
  };
}

export async function getPdfSinglePageBuffer(
  authHeader: string | undefined,
  ebookId: string,
  pageNumber: number
): Promise<Buffer> {
  const ctx = await authorizeReaderRequest(authHeader, ebookId);
  const fullBuf = await getEbookBuffer(ctx);
  const srcDoc = await PDFDocument.load(fullBuf, { ignoreEncryption: true });
  const total = srcDoc.getPageCount();
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > total) {
    throw new HttpError(400, `Página inválida (1 a ${total}).`);
  }

  const singleDoc = await PDFDocument.create();
  const [copiedPage] = await singleDoc.copyPages(srcDoc, [pageNumber - 1]);
  singleDoc.addPage(copiedPage);
  const bytes = await singleDoc.save();
  return Buffer.from(bytes);
}

const MIME_MAP: Record<string, string> = {
  '.xml': 'application/xml; charset=utf-8',
  '.opf': 'application/oebps-package+xml; charset=utf-8',
  '.ncx': 'application/x-dtbncx+xml; charset=utf-8',
  '.xhtml': 'application/xhtml+xml; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

export async function getEpubAssetForReader(
  authHeader: string | undefined,
  ebookId: string,
  assetPath: string
): Promise<{ data: Buffer; contentType: string }> {
  const ctx = await authorizeReaderRequest(authHeader, ebookId);
  const cleanPath = decodeURIComponent(assetPath)
    .replace(/^\/+/, '')
    .replace(/^\.\//, '');
  if (!cleanPath || cleanPath.includes('..') || cleanPath.includes('\\')) {
    throw new HttpError(400, 'Caminho de secção inválido.');
  }

  const fullBuf = await getEbookBuffer(ctx);
  const zip = await JSZip.loadAsync(fullBuf);
  let fileEntry = zip.file(cleanPath);
  if (!fileEntry) {
    const lowerTarget = cleanPath.toLowerCase();
    const matchedKey = Object.keys(zip.files).find(
      (k) => !zip.files[k].dir && k.toLowerCase() === lowerTarget
    );
    if (matchedKey) {
      fileEntry = zip.file(matchedKey);
    }
  }
  if (!fileEntry) {
    throw new HttpError(404, 'Secção do e-book não encontrada.');
  }

  const data = await fileEntry.async('nodebuffer');
  const ext = path.extname(cleanPath).toLowerCase();
  const contentType = MIME_MAP[ext] || 'application/octet-stream';
  return { data, contentType };
}

export async function getFullBookForReader(
  authHeader: string | undefined,
  ebookId: string
): Promise<{ data: Buffer; contentType: string; fileType: 'pdf' | 'epub' }> {
  const ctx = await authorizeReaderRequest(authHeader, ebookId);
  const data = await getEbookBuffer(ctx);
  const contentType =
    ctx.ebook.fileType === 'epub' ? 'application/epub+zip' : 'application/pdf';
  return { data, contentType, fileType: ctx.ebook.fileType };
}
