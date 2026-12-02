import type { Group } from './types';

export interface Brand {
  id: string;
  group: Group;
  zh: string; // display name (Chinese if there is a settled one)
  en: string;
  kw?: string[]; // extra match keywords (normalized lowercase / Chinese)
  /** short display label where zh alone is ambiguous (凯悦酒店 vs the generic 凯悦) */
  label?: string;
  /** catch-all used for detection only; not a real sub-brand, hidden from the brand collection */
  generic?: boolean;
}

// Ordered so that more specific names come before generic ones (matching uses longest keyword anyway).
export const BRANDS: Brand[] = [
  // ---------------- Hyatt ----------------
  { id: 'park-hyatt', group: 'hyatt', zh: '柏悦', en: 'Park Hyatt' },
  { id: 'alila', group: 'hyatt', zh: '阿丽拉', en: 'Alila' },
  { id: 'andaz', group: 'hyatt', zh: '安达仕', en: 'Andaz' },
  { id: 'grand-hyatt', group: 'hyatt', zh: '君悦', en: 'Grand Hyatt' },
  { id: 'thompson', group: 'hyatt', zh: 'Thompson', en: 'Thompson Hotels', kw: ['thompson'] },
  { id: 'miraval', group: 'hyatt', zh: 'Miraval', en: 'Miraval' },
  { id: 'unbound', group: 'hyatt', zh: '凯悦臻选', en: 'The Unbound Collection', kw: ['unbound collection', 'unbound'] },
  { id: 'the-standard', group: 'hyatt', zh: 'The Standard', en: 'The Standard', kw: ['the standard'] },
  { id: 'hyatt-regency', group: 'hyatt', zh: '凯悦酒店', en: 'Hyatt Regency', kw: ['hyatt regency', '凯悦酒店'], label: '凯悦 Regency' },
  { id: 'hyatt-centric', group: 'hyatt', zh: '凯悦尚萃', en: 'Hyatt Centric' },
  { id: 'hyatt-vivid', group: 'hyatt', zh: 'Hyatt Vivid', en: 'Hyatt Vivid' },
  { id: 'jdv', group: 'hyatt', zh: 'JdV by Hyatt', en: 'JdV by Hyatt', kw: ['jdv'] },
  { id: 'destination', group: 'hyatt', zh: 'Destination by Hyatt', en: 'Destination by Hyatt', kw: ['destination by hyatt'] },
  { id: 'caption', group: 'hyatt', zh: 'Caption by Hyatt', en: 'Caption by Hyatt', kw: ['caption by hyatt'] },
  { id: 'hyatt-place', group: 'hyatt', zh: '凯悦嘉轩', en: 'Hyatt Place' },
  { id: 'hyatt-house', group: 'hyatt', zh: '凯悦嘉寓', en: 'Hyatt House' },
  { id: 'hyatt-studios', group: 'hyatt', zh: 'Hyatt Studios', en: 'Hyatt Studios' },
  { id: 'hyatt-select', group: 'hyatt', zh: 'Hyatt Select', en: 'Hyatt Select' },
  { id: 'hyatt-ziva', group: 'hyatt', zh: 'Hyatt Ziva', en: 'Hyatt Ziva' },
  { id: 'hyatt-zilara', group: 'hyatt', zh: 'Hyatt Zilara', en: 'Hyatt Zilara' },
  { id: 'secrets', group: 'hyatt', zh: 'Secrets', en: 'Secrets Resorts', kw: ['secrets'] },
  { id: 'dreams', group: 'hyatt', zh: 'Dreams', en: 'Dreams Resorts', kw: ['dreams resort'] },
  { id: 'zoetry', group: 'hyatt', zh: 'Zoëtry', en: 'Zoëtry', kw: ['zoetry'] },
  { id: 'hyatt', group: 'hyatt', zh: '凯悦', en: 'Hyatt', kw: ['hyatt', '凯悦'], generic: true },

  // ---------------- Hilton ----------------
  { id: 'waldorf', group: 'hilton', zh: '华尔道夫', en: 'Waldorf Astoria', kw: ['waldorf'] },
  { id: 'lxr', group: 'hilton', zh: 'LXR', en: 'LXR Hotels & Resorts', kw: ['lxr'] },
  { id: 'conrad', group: 'hilton', zh: '康莱德', en: 'Conrad' },
  { id: 'nomad', group: 'hilton', zh: 'NoMad', en: 'NoMad', kw: ['nomad'] },
  { id: 'signia', group: 'hilton', zh: 'Signia', en: 'Signia by Hilton', kw: ['signia'] },
  { id: 'canopy', group: 'hilton', zh: '希尔顿嘉悦里', en: 'Canopy by Hilton', kw: ['canopy', '嘉悦里'] },
  { id: 'curio', group: 'hilton', zh: '希尔顿格芮精选', en: 'Curio Collection', kw: ['curio', '格芮'] },
  { id: 'tapestry', group: 'hilton', zh: 'Tapestry Collection', en: 'Tapestry Collection', kw: ['tapestry'] },
  { id: 'graduate', group: 'hilton', zh: 'Graduate', en: 'Graduate by Hilton', kw: ['graduate'] },
  { id: 'motto', group: 'hilton', zh: 'Motto', en: 'Motto by Hilton', kw: ['motto'] },
  { id: 'doubletree', group: 'hilton', zh: '希尔顿逸林', en: 'DoubleTree by Hilton', kw: ['doubletree', '逸林'] },
  { id: 'embassy', group: 'hilton', zh: 'Embassy Suites', en: 'Embassy Suites', kw: ['embassy suites'] },
  { id: 'hilton-garden', group: 'hilton', zh: '希尔顿花园酒店', en: 'Hilton Garden Inn', kw: ['hilton garden inn', 'garden inn', '希尔顿花园'] },
  { id: 'hampton', group: 'hilton', zh: '希尔顿欢朋', en: 'Hampton by Hilton', kw: ['hampton', '欢朋'] },
  { id: 'tru', group: 'hilton', zh: 'Tru by Hilton', en: 'Tru by Hilton', kw: ['tru by hilton'] },
  { id: 'spark', group: 'hilton', zh: 'Spark by Hilton', en: 'Spark by Hilton', kw: ['spark by hilton'] },
  { id: 'homewood', group: 'hilton', zh: '希尔顿惠庭', en: 'Homewood Suites', kw: ['homewood', '惠庭'] },
  { id: 'home2', group: 'hilton', zh: 'Home2 Suites', en: 'Home2 Suites', kw: ['home2'] },
  { id: 'hilton-grand-vacations', group: 'hilton', zh: 'Hilton Grand Vacations', en: 'Hilton Grand Vacations', kw: ['grand vacations'] },
  { id: 'hilton', group: 'hilton', zh: '希尔顿', en: 'Hilton', kw: ['hilton', '希尔顿'] },

  // ---------------- Marriott ----------------
  { id: 'ritz-reserve', group: 'marriott', zh: '丽思卡尔顿隐世', en: 'Ritz-Carlton Reserve', kw: ['ritz-carlton reserve', 'ritz carlton reserve'] },
  { id: 'ritz', group: 'marriott', zh: '丽思卡尔顿', en: 'The Ritz-Carlton', kw: ['ritz-carlton', 'ritz carlton', 'ritzcarlton', '丽思'] },
  { id: 'bulgari', group: 'marriott', zh: '宝格丽', en: 'Bulgari Hotels', kw: ['bulgari', 'bvlgari'] },
  { id: 'st-regis', group: 'marriott', zh: '瑞吉', en: 'St. Regis', kw: ['st. regis', 'st regis', 'saint regis'] },
  { id: 'edition', group: 'marriott', zh: '艾迪逊', en: 'EDITION', kw: ['edition'] },
  { id: 'luxury-collection', group: 'marriott', zh: '豪华精选', en: 'The Luxury Collection', kw: ['luxury collection'] },
  { id: 'w', group: 'marriott', zh: 'W酒店', en: 'W Hotels', kw: ['w hotel', 'w酒店'] },
  { id: 'jw', group: 'marriott', zh: 'JW万豪', en: 'JW Marriott', kw: ['jw marriott', 'jw万豪'] },
  { id: 'sheraton', group: 'marriott', zh: '喜来登', en: 'Sheraton' },
  { id: 'westin', group: 'marriott', zh: '威斯汀', en: 'Westin' },
  { id: 'le-meridien', group: 'marriott', zh: '艾美', en: 'Le Méridien', kw: ['le meridien', 'meridien'] },
  { id: 'renaissance', group: 'marriott', zh: '万丽', en: 'Renaissance' },
  { id: 'autograph', group: 'marriott', zh: '傲途格精选', en: 'Autograph Collection', kw: ['autograph collection', 'autograph'] },
  { id: 'tribute', group: 'marriott', zh: '臻品之选', en: 'Tribute Portfolio', kw: ['tribute portfolio'] },
  { id: 'design-hotels', group: 'marriott', zh: 'Design Hotels', en: 'Design Hotels', kw: ['design hotels'] },
  { id: 'gaylord', group: 'marriott', zh: 'Gaylord', en: 'Gaylord Hotels', kw: ['gaylord'] },
  { id: 'delta', group: 'marriott', zh: '德尔塔', en: 'Delta Hotels', kw: ['delta hotels'] },
  { id: 'courtyard', group: 'marriott', zh: '万怡', en: 'Courtyard' },
  { id: 'four-points', group: 'marriott', zh: '福朋喜来登', en: 'Four Points', kw: ['four points', '福朋'] },
  { id: 'springhill', group: 'marriott', zh: 'SpringHill Suites', en: 'SpringHill Suites', kw: ['springhill'] },
  { id: 'fairfield', group: 'marriott', zh: '万枫', en: 'Fairfield', kw: ['fairfield'] },
  { id: 'ac', group: 'marriott', zh: 'AC酒店', en: 'AC Hotels', kw: ['ac hotel'] },
  { id: 'aloft', group: 'marriott', zh: '雅乐轩', en: 'Aloft' },
  { id: 'moxy', group: 'marriott', zh: 'Moxy', en: 'Moxy' },
  { id: 'residence-inn', group: 'marriott', zh: 'Residence Inn', en: 'Residence Inn', kw: ['residence inn'] },
  { id: 'towneplace', group: 'marriott', zh: 'TownePlace Suites', en: 'TownePlace Suites', kw: ['towneplace'] },
  { id: 'element', group: 'marriott', zh: '源宿', en: 'Element', kw: ['element by westin', 'element hotel'] },
  { id: 'marriott-exec', group: 'marriott', zh: '万豪行政公寓', en: 'Marriott Executive Apartments', kw: ['executive apartments'] },
  { id: 'marriott', group: 'marriott', zh: '万豪', en: 'Marriott', kw: ['marriott', '万豪'] },

  // ---------------- IHG ----------------
  { id: 'six-senses', group: 'ihg', zh: '六善', en: 'Six Senses', kw: ['six senses'] },
  { id: 'regent', group: 'ihg', zh: '丽晶', en: 'Regent' },
  { id: 'intercontinental', group: 'ihg', zh: '洲际', en: 'InterContinental', kw: ['intercontinental', 'inter continental'] },
  { id: 'kimpton', group: 'ihg', zh: '金普顿', en: 'Kimpton' },
  { id: 'vignette', group: 'ihg', zh: 'Vignette Collection', en: 'Vignette Collection', kw: ['vignette'] },
  { id: 'indigo', group: 'ihg', zh: '英迪格', en: 'Hotel Indigo', kw: ['indigo'] },
  { id: 'hualuxe', group: 'ihg', zh: '华邑', en: 'HUALUXE', kw: ['hualuxe'] },
  { id: 'crowne-plaza', group: 'ihg', zh: '皇冠假日', en: 'Crowne Plaza', kw: ['crowne plaza'] },
  { id: 'voco', group: 'ihg', zh: 'voco', en: 'voco' },
  { id: 'even', group: 'ihg', zh: 'EVEN', en: 'EVEN Hotels', kw: ['even hotel'] },
  { id: 'holiday-inn-express', group: 'ihg', zh: '智选假日', en: 'Holiday Inn Express', kw: ['holiday inn express', '智选假日'] },
  { id: 'holiday-inn', group: 'ihg', zh: '假日', en: 'Holiday Inn', kw: ['holiday inn', '假日酒店'] },
  { id: 'staybridge', group: 'ihg', zh: 'Staybridge Suites', en: 'Staybridge Suites', kw: ['staybridge'] },
  { id: 'candlewood', group: 'ihg', zh: 'Candlewood Suites', en: 'Candlewood Suites', kw: ['candlewood'] },
  { id: 'avid', group: 'ihg', zh: 'avid', en: 'avid hotels', kw: ['avid hotel'] },
  { id: 'atwell', group: 'ihg', zh: 'Atwell Suites', en: 'Atwell Suites', kw: ['atwell'] },
  { id: 'garner', group: 'ihg', zh: 'Garner', en: 'Garner', kw: ['garner hotel'] },
  { id: 'ruby', group: 'ihg', zh: 'Ruby', en: 'Ruby Hotels', kw: ['ruby hotel'] },

  // ---------------- Accor ----------------
  { id: 'raffles', group: 'accor', zh: '莱佛士', en: 'Raffles' },
  { id: 'orient-express', group: 'accor', zh: 'Orient Express', en: 'Orient Express', kw: ['orient express'] },
  { id: 'banyan-tree', group: 'accor', zh: '悦榕庄', en: 'Banyan Tree', kw: ['banyan tree'] },
  { id: 'fairmont', group: 'accor', zh: '费尔蒙', en: 'Fairmont' },
  { id: 'sofitel-legend', group: 'accor', zh: '索菲特传奇', en: 'Sofitel Legend', kw: ['sofitel legend'] },
  { id: 'sofitel', group: 'accor', zh: '索菲特', en: 'Sofitel' },
  { id: 'so', group: 'accor', zh: 'SO/', en: 'SO/', kw: ['so/'] },
  { id: 'mgallery', group: 'accor', zh: '美憬阁', en: 'MGallery', kw: ['mgallery'] },
  { id: 'emblems', group: 'accor', zh: 'Emblems', en: 'Emblems Collection', kw: ['emblems'] },
  { id: 'rixos', group: 'accor', zh: 'Rixos', en: 'Rixos' },
  { id: 'delano', group: 'accor', zh: 'Delano', en: 'Delano' },
  { id: 'sls', group: 'accor', zh: 'SLS', en: 'SLS', kw: ['sls hotel'] },
  { id: 'mondrian', group: 'accor', zh: 'Mondrian', en: 'Mondrian' },
  { id: 'hyde', group: 'accor', zh: 'Hyde', en: 'Hyde', kw: ['hyde hotel'] },
  { id: '25hours', group: 'accor', zh: '25hours', en: '25hours Hotels', kw: ['25hours'] },
  { id: 'pullman', group: 'accor', zh: '铂尔曼', en: 'Pullman' },
  { id: 'swissotel', group: 'accor', zh: '瑞士酒店', en: 'Swissôtel', kw: ['swissotel', 'swissôtel'] },
  { id: 'movenpick', group: 'accor', zh: '瑞享', en: 'Mövenpick', kw: ['movenpick', 'mövenpick'] },
  { id: 'grand-mercure', group: 'accor', zh: '美爵', en: 'Grand Mercure', kw: ['grand mercure'] },
  { id: 'peppers', group: 'accor', zh: 'Peppers', en: 'Peppers', kw: ['peppers'] },
  { id: 'sebel', group: 'accor', zh: 'The Sebel', en: 'The Sebel', kw: ['sebel'] },
  { id: 'novotel', group: 'accor', zh: '诺富特', en: 'Novotel' },
  { id: 'mercure', group: 'accor', zh: '美居', en: 'Mercure' },
  { id: 'adagio', group: 'accor', zh: 'Adagio', en: 'Adagio' },
  { id: 'ibis-styles', group: 'accor', zh: '宜必思尚品', en: 'ibis Styles', kw: ['ibis styles'] },
  { id: 'ibis', group: 'accor', zh: '宜必思', en: 'ibis' },
  { id: 'tribe', group: 'accor', zh: 'TRIBE', en: 'TRIBE', kw: ['tribe hotel'] },
];

export const brandById = (id: string) => BRANDS.find((b) => b.id === id);
export const brandLabel = (id: string) => { const b = brandById(id); return b ? b.label ?? b.zh : id; };
/** brands shown in the collection (no catch-alls) */
export const collectibleBrandsOf = (g: Group) => BRANDS.filter((b) => b.group === g && !b.generic);
export const brandsOf = (g: Group) => BRANDS.filter((b) => b.group === g);
