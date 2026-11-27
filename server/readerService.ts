import fs from 'fs';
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
}

function loadAppletConfig(): AppletConfig {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    try {
      return JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as AppletConfig;
    } catch {
      // Fallback para env vars
    }
  }
  return {
    projectId: process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '',
    firestoreDatabaseId:
      process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || '(default)',
    storageBucket:
      process.env.FIREBASE_STORAGE_BUCKET ||
      process.env.VITE_FIREBASE_STORAGE_BUCKET ||
      '',
  };
}

const appletCfg = loadAppletConfig();
const projectId = process.env.FIREBASE_PROJECT_ID || appletCfg.projectId;
const firestoreDbId =
  process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
  appletCfg.firestoreDatabaseId ||
  '(default)';
const storageBucket =
  process.env.FIREBASE_STORAGE_BUCKET || appletCfg.storageBucket || '';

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
  return initializeApp({ projectId });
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

  const adminApp = getAdminApp();
  let decoded;
  try {
    decoded = await getAuth(adminApp).verifyIdToken(idToken);
  } catch {
    throw new HttpError(401, 'Sessão inválida ou expirada. Inicia sessão novamente.');
  }

  if (!decoded.email_verified) {
    throw new HttpError(
      403,
      'Confirma o teu email antes de abrir o leitor Pagefy.'
    );
  }

  const uid = decoded.uid;
  const email = decoded.email || uid;
  const entDocId = `${uid}_${ebookId}`;

  if (hasServiceAccount) {
    const db =
      firestoreDbId && firestoreDbId !== '(default)'
        ? getFirestore(adminApp, firestoreDbId)
        : getFirestore(adminApp);
    const entSnap = await db.collection('entitlements').doc(entDocId).get();
    if (!entSnap.exists || entSnap.data()?.status !== 'active') {
      throw new HttpError(
        403,
        'O teu direito de leitura não está activo ou foi revogado.'
      );
    }
    const ebookSnap = await db.collection('ebooks').doc(ebookId).get();
    if (!ebookSnap.exists) {
      throw new HttpError(404, 'E-book não encontrado.');
    }
    const d = ebookSnap.data()!;
    return {
      uid,
      email,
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
  const entDoc = await fetchFirestoreDocViaUserToken(
    `entitlements/${entDocId}`,
    idToken
  );
  const entStatus = entDoc?.fields?.status?.stringValue;
  if (!entDoc || entStatus !== 'active') {
    throw new HttpError(
      403,
      'O teu direito de leitura não está activo ou foi revogado.'
    );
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

async function tryDownloadFromStorage(filePath: string): Promise<Buffer | null> {
  if (!hasServiceAccount || !storageBucket || !filePath) return null;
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
        ctx.ebook.description || `Bem-vindo à edição digital de "${ctx.ebook.title}", por ${ctx.ebook.author}.`,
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

  // Capa / Página 1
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

  coverPage.drawText(
    'Licença pessoal de leitura associada à conta Pagefy.',
    {
      x: 54,
      y: 90,
      size: 10,
      font: fontRegular,
      color: rgb(0.32, 0.4, 0.46),
    }
  );

  // Capítulos (2 páginas por capítulo para testar retoma na pág. 12!)
  const chapters = getBookChapters(ctx);
  let pageCounter = 2;
  for (const ch of chapters) {
    for (let part = 0; part < 2; part++) {
      const page = pdfDoc.addPage([595, 842]);
      page.drawText(
        part === 0 ? ch.title : `${ch.title} (continuação)`,
        {
          x: 54,
          y: 770,
          size: 16,
          font: fontBold,
          color: rgb(0, 0.42, 0.6),
        }
      );

      let y = 725;
      const sourceParagraphs =
        part === 0
          ? ch.paragraphs
          : [
              ...ch.paragraphs.map(
                (p) => `Aplicação prática: ${p}`
              ),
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

  const fromStorage = await tryDownloadFromStorage(ctx.ebook.filePath);
  const buf = fromStorage
    ? fromStorage
    : ctx.ebook.fileType === 'epub'
      ? await generateSampleEpubBuffer(ctx)
      : await generateSamplePdfBuffer(ctx);

  bufferCache.set(cacheKey, { buf, at: Date.now() });
  return buf;
}

export async function getPdfInfoForReader(
  authHeader: string | undefined,
  ebookId: string
) {
  const ctx = await authorizeReaderRequest(authHeader, ebookId);
  const fullBuf = await getEbookBuffer(ctx);
  const pdfDoc = await PDFDocument.load(fullBuf);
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
  const srcDoc = await PDFDocument.load(fullBuf);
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
  const cleanPath = decodeURIComponent(assetPath).replace(/^\/+/, '');
  if (!cleanPath || cleanPath.includes('..') || cleanPath.includes('\\')) {
    throw new HttpError(400, 'Caminho de secção inválido.');
  }

  const fullBuf = await getEbookBuffer(ctx);
  const zip = await JSZip.loadAsync(fullBuf);
  const fileEntry = zip.file(cleanPath);
  if (!fileEntry) {
    throw new HttpError(404, 'Secção do e-book não encontrada.');
  }

  const data = await fileEntry.async('nodebuffer');
  const ext = path.extname(cleanPath).toLowerCase();
  const contentType = MIME_MAP[ext] || 'application/octet-stream';
  return { data, contentType };
}
