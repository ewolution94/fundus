// Common first names, German and English, for Clean before a chatbot: a first name followed by a
// capitalised word is a person ("Anna Müller"), and one on its own is too ("Hallo Anna,"), unless
// it's also an everyday word (AMBIGUOUS): those count only with a surname ("Mark Twain", never
// "Mark" in "5 Mark"). Hand-made; plain TypeScript, tested in node.

const GERMAN_F = `Anna Maria Emma Mia Sophia Sofia Hannah Hanna Emilia Lina Marie Lea Leonie Lena Laura Julia
Sarah Sara Katharina Johanna Clara Klara Lisa Luisa Louisa Charlotte Amelie Ella Frieda Ida Greta Mila
Paula Nele Lara Jana Sabine Susanne Petra Monika Andrea Claudia Stefanie Nicole Birgit Karin Ursula Ute
Renate Gabriele Brigitte Heike Kerstin Martina Christina Christine Anja Silke Tanja Sandra Katrin
Kathrin Melanie Jessica Jennifer Nadine Simone Elke Ingrid Helga Gisela Inge Hildegard Elisabeth
Margarete Gertrud Anke Bettina Doris Franziska Friederike Isabel Isabell Jasmin Jule Juliane Kristina
Lotte Magdalena Mareike Marlene Miriam Nina Pia Ronja Svenja Theresa Teresa Vanessa Verena Annika
Antonia Carolin Caroline Daniela Eva Fiona Helena Ines Jacqueline Janina Josephine Larissa Lilly Lucia
Luise Maike Marina Melina Merle Michelle Nora Rebecca Regina Selina Tina Ulrike Valentina Yvonne Zoe
Elena Alina Emily Mira Hilde Waltraud Irmgard Edith Erna Christa Barbara Beate Dagmar Angelika Cornelia
Marion Manuela Sonja Silvia Sylvia Tatjana Vera Wiebke Diana Natalie Nathalie Annette Antje Astrid
Carina Dana Denise Eleni Elif Esra Fatma Gudrun Hatice Ilse Irene Jutta Lieselotte Liselotte Marianne
Marta Martha Nadja Natascha Olga Rita Roswitha Sigrid Stephanie Susan Svetlana Tamara Undine Yasemin`;

const GERMAN_M = `Alexander Andreas Michael Thomas Peter Klaus Wolfgang Jürgen Hans Werner Günter Günther Dieter
Horst Helmut Gerhard Manfred Uwe Bernd Stefan Stephan Markus Marcus Matthias Martin Daniel Tobias
Sebastian Florian Jens Jörg Torsten Thorsten Ralf Ralph Rainer Reiner Heinz Karl Carl Friedrich Fritz
Heinrich Hermann Otto Walter Kurt Paul Max Maximilian Felix Lukas Lucas Leon Luca Luka Noah Elias Ben
Finn Fynn Jonas Emil Henry Theo Anton Jakob Jacob Moritz Niklas Nicolas Nils Ole Philipp Simon Tim Timo
Tom Erik Eric Fabian Dominik Kevin Patrick Marcel Dennis Sven Lars Björn Benjamin David Jonathan Julian
Johannes Johann Josef Joseph Konstantin Leonard Lennart Linus Malte Mats Matteo Mathis Mika Oskar
Oscar Pascal Robin Rudolf Samuel Tristan Valentin Vincent Wilhelm Willi Gustav Albert Alfred Bruno
Erich Georg Gerd Holger Ingo Joachim Jochen Lothar Ludwig Norbert Olaf Oliver Reinhard Robert Roland
Rolf Rüdiger Siegfried Steffen Udo Ulrich Volker Wilfried Hendrik Henrik Arne Bastian Christoph Dirk
Detlef Achim Armin Axel Bernhard Carsten Karsten Clemens Eckhard Egon Erwin Franz Gregor Hannes Harald
Hartmut Heiko Jannik Jannis Kilian Lutz Marc Marco Mario Mirko Nico Niko Raphael Rene René Sascha
Silvio Tilo Thilo Ulf Yannick Yusuf Mehmet Mustafa Ali Ahmed Murat Emre Hakan Ibrahim Igor Ivan Dmitri
Sergej Piotr Tomasz Krzysztof Luis Pedro Carlos Antonio Giuseppe Francesco Marek Milos`;

const ENGLISH_F = `Mary Patricia Linda Elizabeth Susan Karen Nancy Betty Margaret Ashley Kimberly Donna Carol
Amanda Dorothy Melissa Deborah Rebecca Sharon Cynthia Kathleen Amy Angela Shirley Brenda Pamela Helen
Samantha Katherine Debra Rachel Carolyn Janet Catherine Heather Diane Ruth Julie Olivia Joyce Virginia
Kelly Lauren Joan Evelyn Judith Megan Cheryl Gloria Ann Madison Frances Kathryn Janice Jean Abigail
Alice Judy Isabella Amelia Ava Harper Chloe Lucy Lily Ellie Sophie Bethany Eleanor Freya Imogen
Matilda Phoebe Harriet Esther Claire Penelope Stella Aria Scarlett Layla Riley Zara Molly Rosie Maisie
Erin Siobhan Aoife Niamh Ciara Kate Katie Jenny Becky Beth Meg Ellen Liz Lizzie Emma Hailey Brooke
Courtney Danielle Jasmine Kayla Lindsay Lindsey Mackenzie Natasha Paige Tiffany Wendy Whitney`;

const ENGLISH_M = `James John William Richard Charles Christopher Matthew Anthony Donald Steven Andrew Joshua
Kenneth Brian George Timothy Ronald Edward Jason Jeffrey Ryan Gary Nicholas Stephen Larry Justin Scott
Brandon Gregory Jerry Tyler Aaron Jose Adam Nathan Douglas Zachary Kyle Ethan Jeremy Keith Roger
Terry Gerald Harold Sean Lawrence Dylan Jesse Bryan Billy Joe Bruce Gabriel Logan Willie Alan Juan
Wayne Elijah Randy Roy Eugene Russell Bobby Mason Philip Louis Harry Leo Archie Alfie Charlie Freddie
Liam Callum Connor Owen Lewis Luke Jake Toby Hugo Finley Rory Seamus Declan Ciaran Ian Neil Graham
Stuart Colin Gordon Tony Steve Mike Chris Dave Sam Dan Matt Nick Rob Bob Jim Jimmy Johnny Fred Ted Ken
Kim Alex Andy Tommy Jamie Danny Phil Ed Eddie Joel Jon Josh Zach Elliot Elliott Isaac Jude Reuben
Stanley Teddy Edgar Hugh Wilfred Arthur Dean Derek Duncan Gavin Glenn Howard Marvin Nigel Trevor`;

/**
 * First names that are also everyday words in English or German ("Will", "May", "Mark", "Rose",
 * "Ernst", "Jan." for January): a person only with a surname after them.
 */
export const AMBIGUOUS = new Set(
  `Will May June April August Mark Art Bill Rose Grace Hope Faith Joy Ruby Daisy Iris Hazel Violet Ivy
Jack Pat Sue Ray Kai Wolf Can Rosa Heide Linde Erika Frank Jade Amber Poppy Holly Summer Dawn Chase
Ernst Till Milan Georgia Florence Victoria Jordan Austin Christian Jan Penny Sunny Rich Don Guy Mo
Gene Earl Reed Dean Lane Hunter Carter Cooper Parker Taylor Bailey Page Sky Rain`.split(/\s+/),
);

/** Every first name in the list. */
export const FIRST_NAMES = new Set(
  [GERMAN_F, GERMAN_M, ENGLISH_F, ENGLISH_M, [...AMBIGUOUS].join(' ')]
    .join(' ')
    .split(/\s+/)
    .filter(Boolean),
);

/**
 * Words that can't be a surname after a first name: pronouns, articles and the nouns that follow a
 * name in an everyday German sentence ("ob Anna Zeit hat", "dass Paul Hunger hat").
 */
export const NOT_SURNAMES = new Set(
  `I The A An And Or But If So Then When Who What Why How Is Are Was Has Have Had Do Does Did Will Can
To Of In On At By For From With Without About My Your His Her Our Their Its This That These Those Hi
Hello Dear Thanks Thank Yes No Not Please Re Fwd Cc
Der Die Das Den Dem Des Ein Eine Einen Einem Einer Und Oder Aber Wenn Dann Als Wie Wer Was Wo Warum
Ich Du Er Sie Es Wir Ihr Mich Dich Sich Uns Euch Ihnen Mein Dein Sein Unser Euer Hallo Liebe Lieber
Danke Ja Nein Nicht Bitte Hat Ist War Wird Kann Soll Muss Mit Von Vom Zu Zum Zur Bei Beim Im In Am An
Auf Aus Für Über Unter Nach Vor Seit Bis Ohne Gegen Heute Morgen Gestern Montag Dienstag Mittwoch
Donnerstag Freitag Samstag Sonntag Monday Tuesday Wednesday Thursday Friday Saturday Sunday
Zeit Lust Hunger Durst Angst Recht Spaß Glück Pech Mut Bescheid Urlaub Geburtstag Feierabend
Interesse Fragen Frage Hilfe Probleme Problem Bock Schuld Ahnung Sorgen Termin Termine Kinder Kind
Geld Kontakt Besuch Ruhe Zeitung Arbeit Schule Uni Team Projekt Firma Grüße Gruß Doktor Professor
Kollege Kollegin Kunde Kundin Herr Frau Mama Papa Oma Opa`.split(/\s+/),
);

/** Lower-case parts of a surname: "von der Leyen", "van den Berg", "de la Cruz". */
export const PARTICLES = new Set(['von', 'van', 'vom', 'zu', 'zum', 'zur', 'de', 'di', 'da', 'du', 'del', 'della', 'le', 'la', 'ten', 'ter', 'op']);
/** What may follow a particle: "von der", "van den", "de la". */
export const SECOND_PARTICLES = new Set(['der', 'den', 'dem', 'de', 'la', 'los', 'las']);
