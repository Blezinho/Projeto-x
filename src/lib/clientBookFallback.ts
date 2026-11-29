import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

interface EbookMeta {
  id: string;
  title: string;
  author: string;
  description: string;
  niche: string;
}

function getBookChapters(ebook: EbookMeta): { title: string; paragraphs: string[] }[] {
  if (ebook.id === 'financas-mocambique') {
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
        title: 'Capítulo 4: Plano de Acção para 90 Dias',
        paragraphs: [
          'Semana 1 a 2: diagnóstico completo das contas e corte imediato de subscrições e gastos supérfluos. Semana 3 a 6: abertura da reserva separada e negociação de dívidas.',
          'Semana 7 a 12: criação de uma fonte complementar de rendimento e revisão mensal do orçamento no último domingo de cada mês.',
        ],
      },
    ];
  }

  if (ebook.id === 'negocios-maputo') {
    return [
      {
        title: 'Capítulo 1: Oportunidades Digitais em Moçambique',
        paragraphs: [
          'O crescimento do acesso móvel e das carteiras digitais como M-Pesa e e-Mola transformou a forma como se vende em Maputo, Matola, Beira, Nampula e em todas as províncias.',
          'Hoje um empreendedor consegue validar um produto ou serviço digital em menos de uma semana sem precisar de loja física nem investimentos pesados em inventário.',
        ],
      },
      {
        title: 'Capítulo 2: Oferta Clara e Vendas pelo WhatsApp',
        paragraphs: [
          'Clientes não compram descrições genéricas; compram a solução para um problema concreto. Define com precisão quem é o teu cliente, qual é a dor principal e que resultado entregas.',
          'Usa códigos curtos por pedido, mensagens pré-preenchidas e confirmação estruturada de pagamento para atender com profissionalismo.',
        ],
      },
    ];
  }

  if (ebook.id === 'cozinha-mocambicana') {
    return [
      {
        title: 'Capítulo 1: A Despensa Moçambicana Contemporânea',
        paragraphs: [
          'A cozinha moçambicana nasce do encontro entre ingredientes da terra e especiarias trazidas pelo Índico: coco fresco, amendoim torrado, folhas de mandioca, limão, malagueta piri-piri e coentros.',
          'Dominar a preparação da base — um refogado lento de cebola, alho e tomate maduro com leite de coco extraído na hora — eleva qualquer prato do quotidiano.',
        ],
      },
      {
        title: 'Capítulo 2: Camarão à Moçambicana e Matapa Cremosa',
        paragraphs: [
          'Selecciona camarão tigre ou médio com casca para preservar o sabor. Marina por 20 minutos com alho picado, sumo de limão fresco, piri-piri moído e azeite.',
          'Para uma matapa equilibrada, pilar ou triturar bem as folhas tenras antes de cozer longamente até perderem qualquer amargor, juntando amendoim torrado moído e leite de coco espesso.',
        ],
      },
    ];
  }

  return [
    {
      title: 'Capítulo 1: Introdução',
      paragraphs: [
        ebook.description ||
          `Bem-vindo à edição digital de "${ebook.title}", por ${ebook.author}.`,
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

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function buildClientFallbackPdfBytes(ebook: EbookMeta): Promise<Uint8Array> {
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

  const titleLines = wrapText(ebook.title, 34);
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

  coverPage.drawText(`Autor: ${ebook.author}`, {
    x: 54,
    y: ty - 16,
    size: 14,
    font: fontRegular,
    color: rgb(0.32, 0.4, 0.46),
  });

  coverPage.drawText(`Nicho: ${ebook.niche}`, {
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

  const chapters = getBookChapters(ebook);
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

      page.drawText(`${ebook.title} — Página ${pageCounter}`, {
        x: 54,
        y: 44,
        size: 9.5,
        font: fontRegular,
        color: rgb(0.47, 0.54, 0.6),
      });
      pageCounter++;
    }
  }

  return pdfDoc.save();
}

export async function buildClientFallbackEpubBuffer(
  ebook: EbookMeta
): Promise<ArrayBuffer> {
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

  const chapters = getBookChapters(ebook);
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
    <dc:identifier id="BookId">pagefy-${escapeXml(ebook.id)}</dc:identifier>
    <dc:title>${escapeXml(ebook.title)}</dc:title>
    <dc:creator>${escapeXml(ebook.author)}</dc:creator>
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
  <head><meta name="dtb:uid" content="pagefy-${escapeXml(ebook.id)}"/></head>
  <docTitle><text>${escapeXml(ebook.title)}</text></docTitle>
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

  return zip.generateAsync({ type: 'arraybuffer' });
}
