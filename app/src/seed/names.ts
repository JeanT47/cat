/** Invented names by cultural background. Combined at random; uniqueness is enforced by the people generator. */
export type Culture = 'fr' | 'en' | 'es' | 'de' | 'it' | 'zh' | 'in' | 'ar' | 'jp' | 'my';

export const NAMES: Record<Culture, { first: string[]; last: string[] }> = {
  fr: {
    first: ['Camille', 'Julien', 'Léa', 'Thomas', 'Chloé', 'Antoine', 'Manon', 'Nicolas', 'Inès', 'Mathieu', 'Sarah', 'Hugo', 'Élodie', 'Baptiste', 'Clara', 'Romain', 'Margaux', 'Étienne', 'Anaïs', 'Quentin'],
    last: ['Lefèvre', 'Moreau', 'Girard', 'Fontaine', 'Rousseau', 'Lambert', 'Mercier', 'Dupuis', 'Bonnet', 'Faure', 'Chevalier', 'Perrin', 'Garnier', 'Roche', 'Colin', 'Arnaud', 'Barbier', 'Vidal', 'Renard', 'Marchand'],
  },
  en: {
    first: ['James', 'Emily', 'Oliver', 'Charlotte', 'Daniel', 'Hannah', 'Ryan', 'Megan', 'Samuel', 'Grace', 'Jack', 'Laura', 'Ethan', 'Natalie', 'Connor', 'Amelia', 'Joshua', 'Tessa', 'Marcus', 'Claire'],
    last: ['Whitfield', 'Harper', 'Bennett', 'Calloway', 'Prescott', 'Holloway', 'Sutton', 'Ashford', 'Gallagher', 'Thornton', 'Maddox', 'Fletcher', 'Hartley', 'Brennan', 'Caldwell', 'Pemberton', 'Rowan', 'Kingsley', 'Lockhart', 'Ellison'],
  },
  es: {
    first: ['Sofía', 'Mateo', 'Valentina', 'Diego', 'Lucía', 'Andrés', 'Camila', 'Javier', 'Isabela', 'Santiago', 'Paula', 'Rafael', 'Marta', 'Álvaro', 'Elena', 'Gabriel', 'Natalia', 'Pablo', 'Daniela', 'Sergio'],
    last: ['Navarro', 'Ortega', 'Castillo', 'Herrera', 'Morales', 'Vega', 'Ramos', 'Cabrera', 'Iglesias', 'Paredes', 'Salazar', 'Cortés', 'Rojas', 'Mendoza', 'Aguilar', 'Soler', 'Campos', 'Ibáñez', 'Fuentes', 'Peña'],
  },
  de: {
    first: ['Jonas', 'Lena', 'Felix', 'Hannah', 'Lukas', 'Mira', 'Maximilian', 'Katharina', 'Tobias', 'Anja', 'Jan', 'Sophie', 'Moritz', 'Greta', 'Florian', 'Johanna', 'Kilian', 'Ines', 'Stefan', 'Marlene'],
    last: ['Brandt', 'Keller', 'Vogel', 'Hartmann', 'Lehmann', 'Schuster', 'Winkler', 'Albrecht', 'Kraus', 'Engel', 'Fischer', 'Böhm', 'Seidel', 'Roth', 'Baumann', 'Köhler', 'Sommer', 'Lang', 'Bauer', 'Wolff'],
  },
  it: {
    first: ['Giulia', 'Marco', 'Francesca', 'Luca', 'Chiara', 'Matteo', 'Elisa', 'Davide', 'Sara', 'Andrea', 'Alessia', 'Stefano', 'Martina', 'Simone', 'Federica', 'Riccardo', 'Silvia', 'Paolo', 'Beatrice', 'Fabio'],
    last: ['Bellini', 'Conti', 'Ferraro', 'Greco', 'Lombardi', 'Marini', 'Rinaldi', 'Santoro', 'Villa', 'Costa', 'Gentile', 'Barone', 'Moretti', 'Sala', 'Pellegrini', 'Basile', 'Fabbri', 'Orlando', 'Caputo', 'Ferri'],
  },
  zh: {
    first: ['Wei', 'Mei', 'Jun', 'Xin', 'Li', 'Yan', 'Hao', 'Jing', 'Ming', 'Lan', 'Tao', 'Ying', 'Kai', 'Fang', 'Bo', 'Hui', 'Chen', 'Yu', 'Lin', 'Qiang'],
    last: ['Tan', 'Lim', 'Wong', 'Chen', 'Liu', 'Zhang', 'Huang', 'Ng', 'Chua', 'Teo', 'Goh', 'Ong', 'Yeo', 'Lau', 'Cheung', 'Sun', 'Xu', 'Zhou', 'Ma', 'Fu'],
  },
  in: {
    first: ['Arjun', 'Priya', 'Rohan', 'Ananya', 'Vikram', 'Neha', 'Karan', 'Meera', 'Aditya', 'Divya', 'Rahul', 'Kavya', 'Siddharth', 'Isha', 'Nikhil', 'Pooja', 'Varun', 'Tara', 'Amit', 'Shreya'],
    last: ['Iyer', 'Menon', 'Kapoor', 'Reddy', 'Sharma', 'Nair', 'Banerjee', 'Desai', 'Joshi', 'Pillai', 'Chopra', 'Rao', 'Mehta', 'Bhatt', 'Kulkarni', 'Singhania', 'Verma', 'Gupta', 'Malhotra', 'Sethi'],
  },
  ar: {
    first: ['Omar', 'Layla', 'Karim', 'Nadia', 'Yusuf', 'Salma', 'Tariq', 'Rania', 'Hassan', 'Dina', 'Malik', 'Amira', 'Zayd', 'Samira', 'Faris', 'Huda', 'Idris', 'Yasmin', 'Walid', 'Noor'],
    last: ['Haddad', 'Mansour', 'Khalil', 'Farouk', 'Saad', 'Nasser', 'Rahman', 'Aziz', 'Suleiman', 'Bakr', 'Darwish', 'Hakim', 'Jaber', 'Mourad', 'Qasim', 'Rashid', 'Sabbagh', 'Tamimi', 'Zaman', 'Fahmy'],
  },
  jp: {
    first: ['Haruto', 'Yui', 'Sota', 'Aoi', 'Ren', 'Hina', 'Kaito', 'Mio', 'Daiki', 'Sakura', 'Yuto', 'Rina', 'Takumi', 'Nanami', 'Riku', 'Emi', 'Shun', 'Akari', 'Kenji', 'Mai'],
    last: ['Tanaka', 'Sato', 'Kobayashi', 'Nakamura', 'Ishikawa', 'Hayashi', 'Mori', 'Okada', 'Fujita', 'Maeda', 'Ogawa', 'Hashimoto', 'Yamada', 'Inoue', 'Kondo', 'Matsuda', 'Aoki', 'Sakamoto', 'Nishida', 'Takagi'],
  },
  my: {
    first: ['Aiman', 'Nurul', 'Hafiz', 'Siti', 'Farhan', 'Aisyah', 'Irfan', 'Zara', 'Haziq', 'Balqis', 'Danish', 'Alia', 'Imran', 'Sofea', 'Rizal', 'Maya', 'Syafiq', 'Dewi', 'Adam', 'Putri'],
    last: ['Abdullah', 'Rahim', 'Hamid', 'Ismail', 'Yusof', 'Karim', 'Osman', 'Hassan', 'Salleh', 'Zainal', 'Jamal', 'Latif', 'Ariffin', 'Bakar', 'Daud', 'Hashim', 'Mokhtar', 'Noor', 'Razak', 'Tahir'],
  },
};

/** Share of each culture among the people of a location. */
export const CULTURE_MIX: Record<string, Partial<Record<Culture, number>>> = {
  paris: { fr: 55, en: 8, es: 8, it: 8, ar: 12, in: 5, de: 4 },
  london: { en: 50, in: 15, ar: 8, fr: 8, es: 6, de: 5, zh: 4, it: 4 },
  'new-york': { en: 45, es: 15, in: 12, zh: 8, ar: 5, it: 6, fr: 4, de: 5 },
  'san-francisco': { en: 38, zh: 20, in: 20, es: 8, jp: 6, de: 4, fr: 4 },
  singapore: { zh: 40, my: 18, in: 20, en: 12, jp: 5, ar: 5 },
};
