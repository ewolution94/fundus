// Round 4's text-and-time samples: what Clean before a chatbot and Markdown are given.
//
//   text4-letter.txt   a German letter to a tax office, full of what gives its writer away
//   text4-email.txt    an English e-mail: names, a UK and a US address, phones, a card
//   text4-notes.md     Markdown with a table, a task list, strikethrough, a link, a picture from the
//                      web (the preview must show its name) and one in the text itself (data:)
//   text4-paste.html   what Google Docs puts on the clipboard: a heading, bold and italic spans, a
//                      link, a list, a table, and a picture from the web

const LETTER = 'Anna Müller\nMusterstraße 12\n10115 Berlin\n\nHamburg, 3. März 2026\n\nSehr geehrte Frau Dr. Schmidt,\n\nmeine Steuer-ID ist 86 095 742 719, bitte überweisen Sie die Erstattung auf\nIBAN DE89 3704 0044 0532 0130 00 (BIC COBADEFFXXX). Sie erreichen mich unter 030 1234567 oder\n+49 (0)171 234 56 78, per Mail an anna.mueller@example.de.\n\nMeine Kreditkarte 4111 1111 1111 1111 wurde am 01.02.2026 belastet. Mein Kollege Paul Becker\n(Hauptstr. 5a, 80331 München) hat das gleiche Problem. Frau Müller aus der Buchhaltung weiß Bescheid,\nProjekt Falke auch.\n\nMit freundlichen Grüßen\nAnna Müller\nServer: 192.168.1.20, siehe https://example.com/fall?id=42.';

const EMAIL = "Hi Jennifer,\n\nthanks for the call. Please send the contract to Jennifer O'Brien at jen.obrien@acme.co.uk or call her on +44 20 7946 0958.\nHer office is at 221B Baker Street, London NW1 6XE. Our US team (Mr. Jones, (555) 123-4567) sits at 1600 Pennsylvania Avenue NW, Washington, DC 20500.\nCard on file: 5500-0000-0000-0004, born March 3rd, 1985. May I ask, will Grace Hopper join? See www.acme.co.uk/team.\nBest,\nTom";

const NOTES = '# Team offsite, 12 June\n\nBring **coffee** and *cake*. The ~~Tuesday~~ Thursday plan is [on the wiki](https://example.com/offsite).\n\n## To do\n\n- [x] book the room\n- [ ] send the invite\n- [ ] order the bus\n\n## Who pays\n\n| Who | Pays | Note |\n|:----|-----:|------|\n| Anna | 12,50 | coffee |\n| Paul | 8,00 | cake |\n\n> Remember: the bus leaves at 9.\n\n```\nnpm run offsite\n```\n\n![Team logo](https://example.com/logo.png)\n![dot](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAwS2OUAAAAABJRU5ErkJggg==)\n';

const PASTE = '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-4a1b"><h2 dir="ltr"><span style="font-weight:700;">Offsite plan</span></h2><p dir="ltr"><span style="font-weight:400;">Bring </span><span style="font-weight:700;">coffee</span><span style="font-weight:400;"> and </span><span style="font-style:italic;">cake</span><span style="font-weight:400;">, see </span><a href="https://example.com/offsite"><span>the wiki</span></a><span>.</span></p><ul><li dir="ltr"><p dir="ltr"><span>book the room</span></p></li><li dir="ltr"><p dir="ltr"><span>send the invite</span></p></li></ul><table><tbody><tr><td><p><span style="font-weight:700;">Who</span></p></td><td><p><span style="font-weight:700;">Pays</span></p></td></tr><tr><td><p><span>Anna</span></p></td><td><p><span>12,50</span></p></td></tr></tbody></table><p><img src="https://example.com/tracker.png" alt="tracker"></p></b>';

export default async function make({ p }) {
  const { writeFile } = await import('node:fs/promises');
  await writeFile(p('text4-letter.txt'), `${LETTER}\n`);
  await writeFile(p('text4-email.txt'), `${EMAIL}\n`);
  await writeFile(p('text4-notes.md'), NOTES);
  await writeFile(p('text4-paste.html'), PASTE);
}
