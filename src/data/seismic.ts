// مواقع البؤر التي يتدرّب عليها مختبر الموجات — تُستخدم أيضاً في التحقق من روابط الأسئلة
export interface Epicenter { id: string; name: string; lat: number; lon: number }

export const EPICENTERS: Epicenter[] = [
  { id: "red-sea", name: "وسط البحر الأحمر", lat: 20.5, lon: 38.2 },
  { id: "east-anatolia", name: "جنوب تركيا (فالق شرق الأناضول)", lat: 37.2, lon: 37.0 },
  { id: "aden", name: "خليج عدن", lat: 12.4, lon: 45.0 },
  { id: "north-iraq", name: "شمال العراق", lat: 36.3, lon: 43.2 },
  { id: "west-desert", name: "الصحراء الغربية بمصر", lat: 26.5, lon: 27.5 },
  { id: "zagros", name: "جنوب إيران (زاغروس)", lat: 29.5, lon: 52.0 },
  { id: "central-arabia", name: "وسط الجزيرة العربية", lat: 25.5, lon: 43.5 },
  { id: "cyprus", name: "قبرص", lat: 35.0, lon: 33.0 },
];

export const isEpicenterId = (id: string) => EPICENTERS.some((e) => e.id === id);
