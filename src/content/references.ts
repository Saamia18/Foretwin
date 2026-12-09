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
}

export const REFERENCES: readonly Reference[] = [
  { id: 'errandonea2020', short: 'Errandonea et al., 2020', authors: 'Errandonea, I., Beltrán, S., Arrizabalaga, S.', year: 2020, title: 'Digital Twin for Maintenance: A Literature Review', venue: 'Computers in Industry 123, 103316', doi: '10.1016/j.compind.2020.103316' },
  { id: 'vandinter2022', short: 'van Dinter et al., 2022', authors: 'van Dinter, R., Tekinerdogan, B., Catal, C.', year: 2022, title: 'Predictive Maintenance Using Digital Twins: A Systematic Literature Review', venue: 'Information and Software Technology 151, 107008', doi: '10.1016/j.infsof.2022.107008' },
  { id: 'zhong2023', short: 'Zhong et al., 2023', authors: 'Zhong, D., Xia, Z., Zhu, Y., Duan, J.', year: 2023, title: 'Overview of Predictive Maintenance Based on Digital Twin Technology', venue: 'Heliyon 9(4), e14534', doi: '10.1016/j.heliyon.2023.e14534' },
  { id: 'soori2023', short: 'Soori et al., 2023', authors: 'Soori, M., Arezoo, B., Dastres, R.', year: 2023, title: 'Digital Twin for Smart Manufacturing: A Review', venue: 'Sustainable Manufacturing and Service Economics 2, 100017', doi: '10.1016/j.smse.2023.100017' },
  { id: 'chen2023', short: 'Chen et al., 2023', authors: 'Chen, C., Fu, H., Zheng, Y., Tao, F., Liu, Y.', year: 2023, title: 'The Advance of Digital Twin for Predictive Maintenance: The Role and Function of Machine Learning', venue: 'Journal of Manufacturing Systems 71, 581-594', doi: '10.1016/j.jmsy.2023.10.010' },
  { id: 'benhnaien2025', short: 'Ben Hnaien et al., 2025', authors: 'Ben Hnaien, H., Gascard, E., Simeu-Abazi, Z., Dhouibi, H.', year: 2025, title: 'A Literature Review: Application of AI for Predictive Maintenance in Digital Twins Across Various Industries', venue: 'IEEE SSD 2025', doi: '10.1109/SSD64182.2025.10989914' },
  { id: 'liu2008', short: 'Liu et al., 2008', authors: 'Liu, F. T., Ting, K. M., Zhou, Z.-H.', year: 2008, title: 'Isolation Forest', venue: 'IEEE International Conference on Data Mining (ICDM 2008)' },
];

export const doiUrl = (doi: string) => `https://doi.org/${doi}`;

export type ReferenceId = 'errandonea2020' | 'vandinter2022' | 'zhong2023' | 'soori2023' | 'chen2023' | 'benhnaien2025' | 'liu2008';

export function referenceById(id: ReferenceId): Reference {
  const r = REFERENCES.find((x) => x.id === id);
  if (!r) throw new Error(`Unknown reference ${id}`);
  return r;
}
