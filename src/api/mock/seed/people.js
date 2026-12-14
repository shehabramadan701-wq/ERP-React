import { r } from './context'

const FIRST_M = ['أحمد', 'محمد', 'محمود', 'مصطفى', 'عمر', 'يوسف', 'كريم', 'طارق', 'حسام', 'إسلام', 'شريف', 'هشام', 'عمرو', 'خالد', 'وليد', 'أيمن', 'سامح', 'رامي', 'مينا', 'بيتر', 'إبراهيم', 'حسن', 'علي', 'زياد', 'مازن', 'أدهم', 'ماركو', 'باسم']
const FIRST_F = ['منى', 'سارة', 'نورهان', 'ياسمين', 'دينا', 'ريهام', 'هبة', 'مريم', 'إيمان', 'شيماء', 'آية', 'رنا', 'نهى', 'مروة', 'فاطمة', 'سلمى', 'ندى', 'مارينا', 'جيهان', 'هاجر', 'نادين']
const LAST = ['عبد العزيز', 'الشافعي', 'حمدي', 'السيد', 'فتحي', 'منصور', 'سليمان', 'رشدي', 'عبد الحميد', 'جاد', 'النجار', 'إسماعيل', 'شكري', 'عادل', 'فوزي', 'حلمي', 'بدوي', 'عزمي', 'نصار', 'الدسوقي', 'رزق', 'زكي', 'جرجس', 'فهمي', 'الحناوي', 'عبد الله']
const LATIN = { 'أحمد': 'ahmed', 'محمد': 'mohamed', 'محمود': 'mahmoud', 'مصطفى': 'mostafa', 'عمر': 'omar', 'يوسف': 'youssef', 'كريم': 'karim', 'طارق': 'tarek', 'حسام': 'hossam', 'إسلام': 'eslam', 'شريف': 'sherif', 'هشام': 'hesham', 'عمرو': 'amr', 'خالد': 'khaled', 'وليد': 'walid', 'أيمن': 'ayman', 'سامح': 'sameh', 'رامي': 'rami', 'مينا': 'mina', 'بيتر': 'peter', 'إبراهيم': 'ibrahim', 'حسن': 'hassan', 'علي': 'ali', 'زياد': 'ziad', 'مازن': 'mazen', 'أدهم': 'adham', 'ماركو': 'marco', 'باسم': 'bassem', 'منى': 'mona', 'سارة': 'sara', 'نورهان': 'nourhan', 'ياسمين': 'yasmin', 'دينا': 'dina', 'ريهام': 'reham', 'هبة': 'heba', 'مريم': 'mariam', 'إيمان': 'eman', 'شيماء': 'shaimaa', 'آية': 'aya', 'رنا': 'rana', 'نهى': 'noha', 'مروة': 'marwa', 'فاطمة': 'fatma', 'سلمى': 'salma', 'ندى': 'nada', 'مارينا': 'marina', 'جيهان': 'gihan', 'هاجر': 'hager', 'نادين': 'nadine' }

const used = new Set()

export function reserveName(name) {
  used.add(name)
}

export function person() {
  for (;;) {
    const female = r.chance(0.42)
    const first = r.pick(female ? FIRST_F : FIRST_M)
    const name = `${first} ${r.pick(LAST)}`
    if (used.has(name)) continue
    used.add(name)
    return { name, first, latin: LATIN[first] }
  }
}

export const phone = () => `01${r.pick(['0', '1', '2', '5'])}${String(r.int(10000000, 99999999))}`
