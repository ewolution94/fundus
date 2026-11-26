// Test data's lists, bundled so nothing is fetched: common first and last names in German and in
// English, common street names, and real cities with one of their postcodes (Germany), a real
// postcode district (UK) or a ZIP code and area code (US). Names are common ones, picked for
// variety; a made-up person is any two of them put together.

export const FIRST_DE = [
  'Anna', 'Emma', 'Mia', 'Hannah', 'Sophia', 'Emilia', 'Lina', 'Marie', 'Lena', 'Mila', 'Clara', 'Lea', 'Leonie', 'Ella', 'Ida',
  'Frieda', 'Greta', 'Johanna', 'Luisa', 'Charlotte', 'Amelie', 'Laura', 'Sarah', 'Julia', 'Lisa', 'Katharina', 'Sophie', 'Paula',
  'Nele', 'Merle', 'Jana', 'Lara', 'Maja', 'Elisa', 'Helena', 'Mathilda', 'Pia', 'Romy', 'Theresa', 'Viktoria', 'Zoe', 'Alina',
  'Antonia', 'Carla', 'Elena', 'Finja', 'Ronja', 'Selina', 'Stella', 'Vanessa', 'Annika', 'Franziska', 'Christina', 'Sabine',
  'Petra', 'Monika', 'Andrea', 'Claudia', 'Susanne', 'Birgit', 'Kerstin', 'Heike', 'Martina', 'Nicole', 'Stefanie', 'Silke', 'Anja',
  'Tanja', 'Katrin', 'Daniela', 'Simone', 'Sandra', 'Melanie', 'Ursula', 'Renate', 'Brigitte', 'Ingrid', 'Gisela', 'Helga', 'Elke',
  'Gabriele', 'Karin', 'Barbara', 'Angelika', 'Sigrid', 'Doris', 'Erika', 'Hildegard', 'Inge', 'Waltraud', 'Marianne', 'Ute',
  'Dagmar', 'Bettina', 'Cornelia', 'Jutta', 'Marion', 'Manuela', 'Ilse', 'Edith', 'Rosemarie', 'Annette', 'Beate', 'Carina',
  'Ricarda', 'Svenja', 'Wiebke', 'Janina', 'Jasmin', 'Yvonne', 'Mareike', 'Henrike', 'Friederike', 'Isabell', 'Lotte', 'Thea',
  'Wilma', 'Mira', 'Luise', 'Jule', 'Josefine', 'Magdalena', 'Ben', 'Paul', 'Leon', 'Finn', 'Noah', 'Elias', 'Luis', 'Felix', 'Jonas',
  'Lukas', 'Maximilian', 'Henry', 'Emil', 'Theo', 'Anton', 'Jakob', 'Moritz', 'Oskar', 'David', 'Julian', 'Niklas', 'Tim', 'Tom',
  'Jan', 'Philipp', 'Simon', 'Fabian', 'Florian', 'Tobias', 'Sebastian', 'Alexander', 'Daniel', 'Christian', 'Michael', 'Thomas',
  'Andreas', 'Stefan', 'Markus', 'Matthias', 'Martin', 'Frank', 'Jürgen', 'Klaus', 'Wolfgang', 'Peter', 'Uwe', 'Dieter', 'Bernd',
  'Ralf', 'Rainer', 'Jörg', 'Holger', 'Thorsten', 'Dirk', 'Sven', 'Kai', 'Lars', 'Jens', 'Olaf', 'Volker', 'Heinz', 'Helmut',
  'Gerhard', 'Günter', 'Horst', 'Manfred', 'Werner', 'Hans', 'Karl', 'Friedrich', 'Wilhelm', 'Hermann', 'Walter', 'Kurt', 'Erich',
  'Otto', 'Ernst', 'Rudolf', 'Johannes', 'Benedikt', 'Konstantin', 'Leonard', 'Mats', 'Ole', 'Malte', 'Hendrik', 'Till', 'Lasse',
  'Jannik', 'Nils', 'Erik', 'Henrik', 'Carl', 'Vincent', 'Valentin', 'Linus', 'Mattis', 'Levi', 'Milan', 'Johann', 'Fritz', 'Kilian',
  'Dominik', 'Patrick', 'Marcel', 'Dennis', 'Sascha', 'Robert', 'Benjamin', 'Jonathan', 'Lennart', 'Hannes', 'Arne', 'Bastian',
  'Timo', 'Marco', 'René', 'Björn', 'Søren',
];

export const LAST_DE = [
  'Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann', 'Schäfer', 'Koch', 'Bauer',
  'Richter', 'Klein', 'Wolf', 'Schröder', 'Neumann', 'Schwarz', 'Zimmermann', 'Braun', 'Krüger', 'Hofmann', 'Hartmann', 'Lange',
  'Schmitt', 'Werner', 'Schmitz', 'Krause', 'Meier', 'Lehmann', 'Schmid', 'Schulze', 'Maier', 'Köhler', 'Herrmann', 'König',
  'Walter', 'Mayer', 'Huber', 'Kaiser', 'Fuchs', 'Peters', 'Lang', 'Scholz', 'Möller', 'Weiß', 'Jung', 'Hahn', 'Schubert', 'Vogel',
  'Friedrich', 'Keller', 'Günther', 'Frank', 'Berger', 'Winkler', 'Roth', 'Beck', 'Lorenz', 'Baumann', 'Franke', 'Albrecht',
  'Schuster', 'Simon', 'Ludwig', 'Böhm', 'Winter', 'Kraus', 'Martin', 'Schumacher', 'Krämer', 'Vogt', 'Stein', 'Jäger', 'Otto',
  'Sommer', 'Groß', 'Seidel', 'Heinrich', 'Brandt', 'Haas', 'Schreiber', 'Graf', 'Schulte', 'Dietrich', 'Ziegler', 'Kuhn', 'Kühn',
  'Pohl', 'Engel', 'Horn', 'Busch', 'Bergmann', 'Thomas', 'Voigt', 'Sauer', 'Arnold', 'Wolff', 'Pfeiffer', 'Ernst', 'Lindner',
  'Hübner', 'Kramer', 'Franz', 'Jansen', 'Peter', 'Hansen', 'Wenzel', 'Götz', 'Paul', 'Riedel', 'Barth', 'Kunz', 'Walther', 'Ulrich',
  'Fiedler', 'Arndt', 'Brinkmann', 'Marx', 'Böttcher', 'Kraft', 'Schütz', 'Schilling', 'Thiel', 'Bock', 'Sander', 'Haase', 'Kruse',
  'Lenz', 'Eckert', 'Wilhelm', 'Stahl', 'Michel', 'Petersen', 'Hesse', 'Schade', 'Kaufmann', 'Ritter', 'Busse', 'Nowak', 'Brenner',
  'Gerlach', 'Beyer', 'Schreiner', 'Bernhardt', 'Rieger', 'Hein', 'Kirchner', 'Ott', 'Schenk', 'Wendt', 'Witt', 'Feldmann',
  'Dittrich', 'Stark', 'Kuhlmann', 'Hauser', 'Mohr', 'Pietsch', 'Seifert', 'Erdmann', 'Zander', 'Reuter', 'Bühler', 'Frey', 'Kolb',
  'Lohmann', 'Brückner', 'Vetter', 'Strauß', 'Hentschel', 'Rösler', 'Jahn', 'Heller', 'Wiegand', 'Nagel', 'Rademacher', 'Baier',
  'Körner', 'Kessler', 'Ebert', 'Adam', 'Dorn', 'Funke', 'Freitag', 'Hagen', 'Gruber', 'Yılmaz', 'Kaya', 'Kowalski', 'Nguyen',
  'Popović', 'Schwab', 'von Berg', 'Meißner', 'Weidner', 'Ahrens',
];

export const FIRST_EN = [
  'Olivia', 'Amelia', 'Isla', 'Ava', 'Emily', 'Sophie', 'Grace', 'Mia', 'Poppy', 'Ella', 'Lily', 'Evie', 'Isabella', 'Sophia', 'Freya',
  'Charlotte', 'Daisy', 'Alice', 'Florence', 'Ruby', 'Chloe', 'Jessica', 'Lucy', 'Sarah', 'Emma', 'Hannah', 'Rebecca', 'Laura',
  'Rachel', 'Katie', 'Megan', 'Lauren', 'Amy', 'Holly', 'Eleanor', 'Harriet', 'Imogen', 'Matilda', 'Phoebe', 'Rosie', 'Zara',
  'Abigail', 'Madison', 'Elizabeth', 'Avery', 'Harper', 'Evelyn', 'Scarlett', 'Victoria', 'Natalie', 'Samantha', 'Ashley', 'Jennifer',
  'Michelle', 'Stephanie', 'Nicole', 'Melissa', 'Kimberly', 'Amanda', 'Heather', 'Karen', 'Susan', 'Linda', 'Patricia', 'Barbara',
  'Margaret', 'Dorothy', 'Helen', 'Carol', 'Ruth', 'Janet', 'Catherine', 'Joanne', 'Claire', 'Nicola', 'Gemma', 'Kirsty', 'Fiona',
  'Siobhan', 'Bethany', 'Jade', 'Leah', 'Naomi', 'Maya', 'Aria', 'Hazel', 'Violet', 'Nora', 'Stella', 'Maisie', 'Esme', 'Willow',
  'Ivy', 'Erin', 'Priya', 'Aisha', 'Mei', 'Oliver', 'George', 'Harry', 'Noah', 'Jack', 'Leo', 'Arthur', 'Muhammad', 'Oscar', 'Charlie',
  'Jacob', 'Thomas', 'William', 'James', 'Henry', 'Alfie', 'Joshua', 'Freddie', 'Archie', 'Theo', 'Isaac', 'Alexander', 'Edward',
  'Daniel', 'Samuel', 'Joseph', 'Max', 'Lucas', 'Ethan', 'Benjamin', 'Liam', 'Mason', 'Logan', 'Elijah', 'Aiden', 'Michael', 'David',
  'John', 'Robert', 'Richard', 'Christopher', 'Matthew', 'Andrew', 'Mark', 'Paul', 'Steven', 'Kevin', 'Brian', 'Gary', 'Jason', 'Ryan',
  'Eric', 'Scott', 'Brandon', 'Tyler', 'Justin', 'Kyle', 'Nathan', 'Adam', 'Peter', 'Simon', 'Stuart', 'Graham', 'Neil', 'Ian',
  'Craig', 'Gareth', 'Owen', 'Rhys', 'Callum', 'Connor', 'Lewis', 'Jamie', 'Dylan', 'Luke', 'Aaron', 'Sean', 'Patrick', 'Declan',
  'Rory', 'Finley', 'Toby', 'Reuben', 'Hugo', 'Felix', 'Sebastian', 'Elliot', 'Caleb', 'Wyatt', 'Grayson', 'Hudson', 'Carter',
  'Jackson', 'Miles', 'Ezra', 'Raj', 'Omar', 'Wei', 'Mateo', 'Diego',
];

export const LAST_EN = [
  'Smith', 'Jones', 'Williams', 'Taylor', 'Brown', 'Davies', 'Evans', 'Wilson', 'Thomas', 'Johnson', 'Roberts', 'Robinson', 'Thompson',
  'Wright', 'Walker', 'White', 'Edwards', 'Hughes', 'Green', 'Hall', 'Lewis', 'Harris', 'Clarke', 'Patel', 'Jackson', 'Wood', 'Turner',
  'Martin', 'Cooper', 'Hill', 'Ward', 'Morris', 'Moore', 'Clark', 'Lee', 'King', 'Baker', 'Harrison', 'Morgan', 'Allen', 'James',
  'Scott', 'Phillips', 'Watson', 'Davis', 'Parker', 'Price', 'Bennett', 'Young', 'Griffiths', 'Mitchell', 'Kelly', 'Cook', 'Carter',
  'Richardson', 'Bailey', 'Collins', 'Bell', 'Shaw', 'Murphy', 'Miller', 'Cox', 'Richards', 'Khan', 'Marshall', 'Anderson', 'Simpson',
  'Ellis', 'Adams', 'Singh', 'Begum', 'Wilkinson', 'Foster', 'Chapman', 'Powell', 'Webb', 'Rogers', 'Gray', 'Mason', 'Ali', 'Hunt',
  'Hussain', 'Campbell', 'Matthews', 'Owen', 'Palmer', 'Holmes', 'Mills', 'Barnes', 'Knight', 'Lloyd', 'Butler', 'Russell', 'Barker',
  'Fisher', 'Stevens', 'Jenkins', 'Murray', 'Dixon', 'Harvey', 'Graham', 'Pearson', 'Ahmed', 'Fletcher', 'Walsh', 'Kaur', 'Gibson',
  'Howard', 'Andrews', 'Stewart', 'Elliott', 'Reynolds', 'Saunders', 'Payne', 'Fox', 'Ford', 'Pearce', 'Day', 'Brooks', 'West',
  'Lawrence', 'Cole', 'Atkinson', 'Bradley', 'Spencer', 'Gill', 'Dawson', 'Ball', 'Burton', 'O’Brien', 'Watts', 'Rose', 'Booth',
  'Perry', 'Ryan', 'Grant', 'Wells', 'Armstrong', 'Francis', 'Rees', 'Hayes', 'Hart', 'Hudson', 'Newman', 'Barrett', 'Webster',
  'Hunter', 'Gregory', 'Carr', 'Lowe', 'Page', 'Marsh', 'Riley', 'Dunn', 'Woods', 'Parsons', 'Berry', 'Stone', 'Reid', 'Holland',
  'Hawkins', 'Harding', 'Porter', 'Robertson', 'Newton', 'Oliver', 'Reed', 'Kennedy', 'Williamson', 'Bird', 'Gardner', 'Shah', 'Dean',
  'Lane', 'Cooke', 'Bates', 'Henderson', 'Parry', 'Burgess', 'Bishop', 'Walton', 'Burns', 'Nicholson', 'Shepherd', 'Ross', 'Cross',
  'Long', 'Freeman', 'Warren', 'Nicholls', 'Hamilton', 'Byrne', 'Sutton', 'McDonald', 'Yates', 'Hodgson', 'Robson', 'Curtis',
  'Hopkins', "O'Connor", 'Harper', 'Coleman', 'Garcia', 'Martinez', 'Rodriguez', 'Hernandez', 'Lopez', 'Gonzalez', 'Nguyen', 'Kim',
  'Wong', 'Chen', 'Kowalski', 'Novak',
];

export const STREETS_DE = [
  'Hauptstraße', 'Schulstraße', 'Gartenstraße', 'Bahnhofstraße', 'Dorfstraße', 'Bergstraße', 'Birkenweg', 'Lindenstraße',
  'Kirchstraße', 'Waldstraße', 'Ringstraße', 'Schillerstraße', 'Goethestraße', 'Wiesenweg', 'Am Sportplatz', 'Feldstraße',
  'Mühlenweg', 'Rosenstraße', 'Blumenstraße', 'Jahnstraße', 'Brunnenstraße', 'Mozartstraße', 'Beethovenstraße', 'Lessingstraße',
  'Uhlandstraße', 'Eichendorffstraße', 'Ahornweg', 'Buchenweg', 'Eichenweg', 'Tannenweg', 'Fliederweg', 'Amselweg', 'Drosselweg',
  'Finkenweg', 'Lerchenweg', 'Meisenweg', 'Am Bach', 'Am Markt', 'Marktplatz', 'Poststraße', 'Industriestraße', 'Mittelstraße',
  'Neue Straße', 'Parkstraße', 'Sonnenstraße', 'Talstraße', 'Wilhelmstraße', 'Friedrichstraße', 'Kantstraße', 'Mühlstraße',
  'Lange Straße', 'Kurze Straße', 'Am Hang', 'Grüner Weg', 'Steinweg', 'Burgstraße', 'Hochstraße', 'Kastanienallee',
  'Weinbergstraße', 'Kreuzstraße', 'Fasanenweg', 'Karlstraße', 'Ludwigstraße', 'Luisenstraße', 'Rathausplatz', 'Am Anger',
  'Heideweg', 'Erlenweg', 'Kirchplatz', 'Schlossstraße',
];

export const STREETS_UK = [
  'High Street', 'Station Road', 'Church Road', 'Main Street', 'Park Road', 'Victoria Road', 'Green Lane', 'Manor Road', 'Church Lane',
  'Park Avenue', 'The Avenue', 'The Crescent', 'Queens Road', 'New Road', 'Grange Road', 'Kings Road', 'Kingsway', 'Windsor Road',
  'Highfield Road', 'Mill Lane', 'Alexandra Road', 'York Road', 'Main Road', 'Broadway', 'King Street', 'The Green', 'Springfield Road',
  'George Street', 'Park Lane', 'Victoria Street', 'Albert Road', 'Queensway', 'New Street', 'Queen Street', 'West Street',
  'North Street', 'The Grove', 'Richmond Road', 'Grove Road', 'South Street', 'School Lane', 'The Drive', 'North Road', 'Stanley Road',
  'Mill Road', 'Orchard Close', 'Meadow Way', 'Chestnut Close', 'Elm Grove', 'St John’s Road',
];

export const STREETS_US = [
  'Main Street', 'Oak Street', 'Maple Avenue', 'Park Avenue', 'Pine Street', 'Cedar Street', 'Elm Street', 'Washington Street',
  'Lake Street', 'Hill Street', 'First Street', 'Second Street', 'Third Street', 'Fourth Street', 'Fifth Street', 'Walnut Street',
  'Spring Street', 'Church Street', 'Jefferson Avenue', 'Lincoln Avenue', 'Highland Avenue', 'Ridge Road', 'River Road', 'Meadow Lane',
  'Willow Street', 'Chestnut Street', 'Franklin Street', 'Center Street', 'Mill Street', 'Jackson Street', 'Union Street',
  'Broad Street', 'Market Street', 'Water Street', 'Prospect Avenue', 'Forest Avenue', 'Grove Street', 'Cherry Street',
  'Lakeview Drive', 'Hillcrest Drive', 'Sunset Drive', 'Valley Road', 'Birch Lane', 'Adams Street', 'Madison Street',
];

/** Real German cities, each with one of its real postcodes. */
export const CITIES_DE: [string, string][] = [
  ['Berlin', '10115'], ['Hamburg', '20095'], ['München', '80331'], ['Köln', '50667'], ['Frankfurt am Main', '60311'],
  ['Stuttgart', '70173'], ['Düsseldorf', '40213'], ['Leipzig', '04109'], ['Dortmund', '44135'], ['Essen', '45127'],
  ['Bremen', '28195'], ['Dresden', '01067'], ['Hannover', '30159'], ['Nürnberg', '90402'], ['Duisburg', '47051'],
  ['Bochum', '44787'], ['Wuppertal', '42103'], ['Bielefeld', '33602'], ['Bonn', '53111'], ['Münster', '48143'],
  ['Mannheim', '68159'], ['Karlsruhe', '76133'], ['Augsburg', '86150'], ['Wiesbaden', '65183'], ['Mönchengladbach', '41061'],
  ['Gelsenkirchen', '45879'], ['Aachen', '52062'], ['Braunschweig', '38100'], ['Kiel', '24103'], ['Chemnitz', '09111'],
  ['Halle (Saale)', '06108'], ['Magdeburg', '39104'], ['Freiburg im Breisgau', '79098'], ['Krefeld', '47798'], ['Mainz', '55116'],
  ['Lübeck', '23552'], ['Erfurt', '99084'], ['Oberhausen', '46045'], ['Rostock', '18055'], ['Kassel', '34117'],
  ['Hagen', '58095'], ['Potsdam', '14467'], ['Saarbrücken', '66111'], ['Hamm', '59065'], ['Ludwigshafen am Rhein', '67059'],
  ['Mülheim an der Ruhr', '45468'], ['Oldenburg', '26122'], ['Osnabrück', '49074'], ['Leverkusen', '51373'], ['Darmstadt', '64283'],
  ['Heidelberg', '69117'], ['Solingen', '42651'], ['Herne', '44623'], ['Neuss', '41460'], ['Regensburg', '93047'],
  ['Paderborn', '33098'], ['Ingolstadt', '85049'], ['Offenbach am Main', '63065'], ['Würzburg', '97070'], ['Fürth', '90762'],
  ['Ulm', '89073'], ['Heilbronn', '74072'], ['Pforzheim', '75175'], ['Wolfsburg', '38440'], ['Göttingen', '37073'],
  ['Bottrop', '46236'], ['Reutlingen', '72764'], ['Koblenz', '56068'], ['Bremerhaven', '27568'], ['Recklinghausen', '45657'],
  ['Erlangen', '91052'], ['Bergisch Gladbach', '51465'], ['Remscheid', '42853'], ['Jena', '07743'], ['Trier', '54290'],
  ['Salzgitter', '38226'], ['Moers', '47441'], ['Siegen', '57072'], ['Hildesheim', '31134'], ['Gütersloh', '33330'],
  ['Kaiserslautern', '67655'], ['Cottbus', '03046'], ['Schwerin', '19053'], ['Witten', '58452'], ['Gera', '07545'],
  ['Zwickau', '08056'], ['Flensburg', '24937'], ['Tübingen', '72070'], ['Konstanz', '78462'], ['Worms', '67547'],
  ['Bamberg', '96047'], ['Rosenheim', '83022'], ['Lüneburg', '21335'], ['Bayreuth', '95444'], ['Celle', '29221'],
  ['Landshut', '84028'], ['Fulda', '36037'], ['Weimar', '99423'], ['Passau', '94032'], ['Greifswald', '17489'],
  ['Stralsund', '18439'], ['Görlitz', '02826'], ['Frankfurt (Oder)', '15230'], ['Coburg', '96450'], ['Speyer', '67346'],
  ['Gießen', '35390'], ['Marburg', '35037'], ['Emden', '26721'], ['Cuxhaven', '27472'], ['Goslar', '38640'],
];

/** UK cities and towns with one of their real postcode districts; the rest of a postcode is made up. */
export const CITIES_UK: [string, string][] = [
  ['London', 'SE1'], ['London', 'N1'], ['London', 'E1'], ['Birmingham', 'B1'], ['Manchester', 'M1'], ['Leeds', 'LS1'],
  ['Glasgow', 'G1'], ['Liverpool', 'L1'], ['Bristol', 'BS1'], ['Sheffield', 'S1'], ['Edinburgh', 'EH1'], ['Cardiff', 'CF10'],
  ['Leicester', 'LE1'], ['Coventry', 'CV1'], ['Bradford', 'BD1'], ['Belfast', 'BT1'], ['Nottingham', 'NG1'],
  ['Newcastle upon Tyne', 'NE1'], ['Hull', 'HU1'], ['Southampton', 'SO14'], ['Portsmouth', 'PO1'], ['Plymouth', 'PL1'],
  ['Brighton', 'BN1'], ['Reading', 'RG1'], ['Derby', 'DE1'], ['Wolverhampton', 'WV1'], ['Aberdeen', 'AB10'], ['Swansea', 'SA1'],
  ['Stoke-on-Trent', 'ST1'], ['Norwich', 'NR1'], ['Sunderland', 'SR1'], ['York', 'YO1'], ['Oxford', 'OX1'], ['Cambridge', 'CB2'],
  ['Exeter', 'EX1'], ['Bath', 'BA1'], ['Dundee', 'DD1'], ['Inverness', 'IV1'], ['Luton', 'LU1'], ['Preston', 'PR1'],
  ['Northampton', 'NN1'], ['Ipswich', 'IP1'], ['Gloucester', 'GL1'], ['Canterbury', 'CT1'], ['Lincoln', 'LN1'], ['Carlisle', 'CA1'],
  ['Chester', 'CH1'], ['Worcester', 'WR1'], ['Lancaster', 'LA1'], ['Durham', 'DH1'], ['Salisbury', 'SP1'], ['Bournemouth', 'BH1'],
  ['Middlesbrough', 'TS1'], ['Bolton', 'BL1'], ['Swindon', 'SN1'], ['Peterborough', 'PE1'], ['Colchester', 'CO1'], ['Chelmsford', 'CM1'],
];

/** US cities with their state, a real ZIP code and the city's area code. */
export const CITIES_US: [string, string, string, string][] = [
  ['New York', 'NY', '10001', '212'], ['Los Angeles', 'CA', '90012', '213'], ['Chicago', 'IL', '60601', '312'],
  ['Houston', 'TX', '77002', '713'], ['Phoenix', 'AZ', '85004', '602'], ['Philadelphia', 'PA', '19103', '215'],
  ['San Antonio', 'TX', '78205', '210'], ['San Diego', 'CA', '92101', '619'], ['Dallas', 'TX', '75201', '214'],
  ['San Jose', 'CA', '95113', '408'], ['Austin', 'TX', '78701', '512'], ['Jacksonville', 'FL', '32202', '904'],
  ['Columbus', 'OH', '43215', '614'], ['Indianapolis', 'IN', '46204', '317'], ['Charlotte', 'NC', '28202', '704'],
  ['San Francisco', 'CA', '94103', '415'], ['Seattle', 'WA', '98101', '206'], ['Denver', 'CO', '80202', '303'],
  ['Washington', 'DC', '20001', '202'], ['Boston', 'MA', '02108', '617'], ['Nashville', 'TN', '37203', '615'],
  ['Portland', 'OR', '97204', '503'], ['Las Vegas', 'NV', '89101', '702'], ['Detroit', 'MI', '48226', '313'],
  ['Memphis', 'TN', '38103', '901'], ['Louisville', 'KY', '40202', '502'], ['Baltimore', 'MD', '21202', '410'],
  ['Milwaukee', 'WI', '53202', '414'], ['Albuquerque', 'NM', '87102', '505'], ['Tucson', 'AZ', '85701', '520'],
  ['Fresno', 'CA', '93721', '559'], ['Sacramento', 'CA', '95814', '916'], ['Kansas City', 'MO', '64105', '816'],
  ['Atlanta', 'GA', '30303', '404'], ['Miami', 'FL', '33130', '305'], ['Minneapolis', 'MN', '55401', '612'],
  ['Cleveland', 'OH', '44113', '216'], ['Pittsburgh', 'PA', '15222', '412'], ['St. Louis', 'MO', '63101', '314'],
  ['Cincinnati', 'OH', '45202', '513'], ['Orlando', 'FL', '32801', '407'], ['Tampa', 'FL', '33602', '813'],
  ['Raleigh', 'NC', '27601', '919'], ['Omaha', 'NE', '68102', '402'], ['Salt Lake City', 'UT', '84101', '801'],
  ['Richmond', 'VA', '23219', '804'], ['New Orleans', 'LA', '70112', '504'], ['Buffalo', 'NY', '14202', '716'],
  ['Madison', 'WI', '53703', '608'], ['Boise', 'ID', '83702', '208'], ['Anchorage', 'AK', '99501', '907'],
  ['Honolulu', 'HI', '96813', '808'], ['Burlington', 'VT', '05401', '802'], ['Portland', 'ME', '04101', '207'],
];

/** Made-up companies: a first part, a trade, a legal form. */
export const COMPANY_DE = {
  first: ['Nord', 'Süd', 'Alpen', 'Rhein', 'Elb', 'Hanse', 'Silber', 'Stern', 'Licht', 'Tannen', 'Brücken', 'Kiesel', 'Falken', 'Linden', 'Morgen', 'Weit', 'Klar', 'Fern', 'Eichen', 'Bergquell'],
  trade: ['Logistik', 'Software', 'Bau', 'Druck', 'Medien', 'Technik', 'Handel', 'Beratung', 'Solar', 'Holzbau', 'Metallbau', 'Feinkost', 'Möbel', 'Optik', 'Textil', 'Elektro', 'Reisen', 'Gartenbau', 'Analytik', 'Verpackung'],
  form: ['GmbH', 'GmbH', 'GmbH', 'AG', 'GmbH & Co. KG', 'KG', 'UG (haftungsbeschränkt)', 'e. K.'],
};

export const COMPANY_EN = {
  first: ['Northwind', 'Bright', 'Silverline', 'Bluefield', 'Goldcrest', 'Summitview', 'Harbourside', 'Maplewood', 'Ironbridge', 'Clearwater', 'Swiftwell', 'Oakridge', 'Redfern', 'Stonegate', 'Westbrook', 'Fairhaven', 'Highmoor', 'Kestrel', 'Larkspur', 'Thornbury'],
  trade: ['Logistics', 'Software', 'Builders', 'Print', 'Media', 'Systems', 'Trading', 'Consulting', 'Solar', 'Timber', 'Metals', 'Foods', 'Furniture', 'Optics', 'Textiles', 'Electrics', 'Travel', 'Gardens', 'Analytics', 'Packaging'],
  uk: ['Ltd', 'Ltd', 'Ltd', 'PLC', 'LLP'],
  us: ['Inc.', 'Inc.', 'LLC', 'LLC', 'Corp.'],
};
