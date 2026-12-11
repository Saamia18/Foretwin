/** References: short citations for the UI, full entries with DOI links for the About page. */
export interface Reference {
  id: string;
  /** Short citation, e.g. "Liu et al., 2008". */
  short: string;
  authors: string;
  year: number;
  title: string;
  venue: string;
  doi?: string;
  /** Link for entries without a DOI (for example a dataset page). */
  url?: string;
}

export const REFERENCES: readonly Reference[] = [
  { id: 'errandonea2020', short: 'Errandonea et al., 2020', authors: 'Errandonea, I., Beltrán, S., Arrizabalaga, S.', year: 2020, title: 'Digital Twin for Maintenance: A Literature Review', venue: 'Computers in Industry 123, 103316', doi: '10.1016/j.compind.2020.103316' },
  { id: 'vandinter2022', short: 'van Dinter et al., 2022', authors: 'van Dinter, R., Tekinerdogan, B., Catal, C.', year: 2022, title: 'Predictive Maintenance Using Digital Twins: A Systematic Literature Review', venue: 'Information and Software Technology 151, 107008', doi: '10.1016/j.infsof.2022.107008' },
  { id: 'zhong2023', short: 'Zhong et al., 2023', authors: 'Zhong, D., Xia, Z., Zhu, Y., Duan, J.', year: 2023, title: 'Overview of Predictive Maintenance Based on Digital Twin Technology', venue: 'Heliyon 9(4), e14534', doi: '10.1016/j.heliyon.2023.e14534' },
  { id: 'soori2023', short: 'Soori et al., 2023', authors: 'Soori, M., Arezoo, B., Dastres, R.', year: 2023, title: 'Digital Twin for Smart Manufacturing: A Review', venue: 'Sustainable Manufacturing and Service Economics 2, 100017', doi: '10.1016/j.smse.2023.100017' },
  { id: 'chen2023', short: 'Chen et al., 2023', authors: 'Chen, C., Fu, H., Zheng, Y., Tao, F., Liu, Y.', year: 2023, title: 'The Advance of Digital Twin for Predictive Maintenance: The Role and Function of Machine Learning', venue: 'Journal of Manufacturing Systems 71, 581-594', doi: '10.1016/j.jmsy.2023.10.010' },
  { id: 'benhnaien2025', short: 'Ben Hnaien et al., 2025', authors: 'Ben Hnaien, H., Gascard, E., Simeu-Abazi, Z., Dhouibi, H.', year: 2025, title: 'A Literature Review: Application of AI for Predictive Maintenance in Digital Twins Across Various Industries', venue: 'IEEE SSD 2025', doi: '10.1109/SSD64182.2025.10989914' },
  { id: 'liu2008', short: 'Liu et al., 2008', authors: 'Liu, F. T., Ting, K. M., Zhou, Z.-H.', year: 2008, title: 'Isolation Forest', venue: 'IEEE International Conference on Data Mining (ICDM 2008)' },
  { id: 'davari2021', short: 'Davari et al., 2021', authors: 'Davari, N., Veloso, B., Ribeiro, R. P., Pereira, P. M., Gama, J.', year: 2021, title: 'Predictive maintenance based on anomaly detection using deep learning for air production unit in the railway industry', venue: 'IEEE International Conference on Data Science and Advanced Analytics (DSAA 2021)', doi: '10.1109/DSAA53316.2021.9564181' },
  { id: 'veloso2022', short: 'Veloso et al., 2022', authors: 'Veloso, B., Ribeiro, R. P., Pereira, P. M., Gama, J.', year: 2022, title: 'The MetroPT dataset for predictive maintenance', venue: 'Scientific Data 9, 764', doi: '10.1038/s41597-022-01877-3' },
  { id: 'metropt3', short: 'MetroPT-3, UCI 791', authors: 'UCI Machine Learning Repository', year: 2023, title: 'MetroPT-3 Dataset (dataset 791, CC BY 4.0)', venue: 'UCI Machine Learning Repository', url: 'https://archive.ics.uci.edu/dataset/791/metropt+3+dataset' },
  { id: 'katser2020', short: 'Katser and Kozitsin, 2020', authors: 'Katser, I. D., Kozitsin, V. O.', year: 2020, title: 'Skoltech Anomaly Benchmark (SKAB)', venue: 'Kaggle (GPL v3.0)', doi: '10.34740/KAGGLE/DSV/1693952' },
];

export const doiUrl = (doi: string) => `https://doi.org/${doi}`;

export type ReferenceId = 'errandonea2020' | 'vandinter2022' | 'zhong2023' | 'soori2023' | 'chen2023' | 'benhnaien2025' | 'liu2008' | 'davari2021' | 'veloso2022' | 'metropt3' | 'katser2020';

export function referenceById(id: ReferenceId): Reference {
  const r = REFERENCES.find((x) => x.id === id);
  if (!r) throw new Error(`Unknown reference ${id}`);
  return r;
}
