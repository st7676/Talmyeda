# Talmyeda Frontend

פרונטנד React + TypeScript + MUI עבור [talmyeda-backend](../talmyeda-backend) —
פלטפורמת SaaS רב-דיירותית לניהול מוסדות חינוך. ארוז גם כאפליקציית דסקטופ (Electron) —
נפתח מאייקון על שולחן העבודה, לא כאתר בדפדפן.

## מה יש כאן

- כניסה למערכת (JWT) + מסך חובת שינוי סיסמה בכניסה ראשונה
- לוח בקרה עם ניווט מותאם לפי תפקיד (ADMIN / STAFF / PARTICIPANT)
- ניהול משתתפים, צוות וקבוצות (CRUD מלא, כולל שדות מותאמים אישית — Dynamic Fields)
- ניהול בקשות הרשמה (אישור/דחייה), כולל **בחירת התפקיד הסופי** (תלמיד/צוות) באישור
- **מנהל-על** (מוסדות): הוספת מוסד ישירות, הזמנת מוסד במייל עם קישור אישי חד-פעמי, ואישור/השעיה
- מסכים ציבוריים (בלי התחברות): `/welcome` (הסבר לתלמידים וצוות), `/join` (בקשת הצטרפות לפי קישור
  המוסד), `/register` (רישום מוסד פתוח), `/register?invite=…` (הפעלת מוסד מוזמן)
- ניהול הגדרות שדות דינמיים (Field Definitions) ואפשרויות בחירה (Field Options)
- ניהול משתמשי מערכת
- הגדרות מוסד

הממשק כתוב מימין לשמאל (RTL) בעברית.

## הרצה מקומית

```bash
npm install
cp .env.example .env   # ולעדכן VITE_API_URL אם צריך
npm run dev
```

ברירת המחדל: השרת (talmyeda-backend) רץ בכתובת `http://localhost:3000`.

## פקודות

- `npm run dev` — שרת פיתוח (דפדפן, ל-hot reload מהיר בזמן עבודה על הקוד)
- `npm run build` — בדיקת טיפוסים (`tsc -b`) + build לפרודקשן
- `npm run lint` — oxlint
- `npm test` — בדיקות (Vitest + Testing Library), `npm run test:watch` להרצה רציפה
- `npm run preview` — הרצת build לוקאלית
- `npm run electron:dev` — מריץ את האפליקציה כחלון דסקטופ (Electron) מול קוד המקור, עם hot reload
- `npm run electron:build` — בונה קובץ התקנה (`.exe`, NSIS) לתיקיית `release/` — כולל אייקון על שולחן העבודה ותפריט Start

## התקנה כאפליקציית דסקטופ

```bash
npm run electron:build
```

זה מייצר מתקין ב-`release/` (למשל `תלמידה Setup 0.0.0.exe`). הרצת המתקין יוצרת קיצור דרך על
שולחן העבודה ובתפריט ההתחלה — פתיחה כמו כל תוכנה אחרת, לא דרך דפדפן. האפליקציה עדיין מתחברת
לבקאנד דרך הרשת (HTTP רגיל) בדיוק כמו בגרסת הדפדפן — רק החלון עצמו הוא native.
כתובת ה-API נקבעת לפי `VITE_API_URL` **בזמן ה-build**, כך שיש לוודא ש-`.env` מצביע לכתובת
הבקאנד הנכונה (production/staging/local) לפני `electron:build`.

## מבנה

```
electron/
  main.cjs      תהליך ה-Electron הראשי — פותח חלון דסקטופ שטוען את ה-React app
build/
  icon.png      אייקון האפליקציה (מומר אוטומטית ל-.ico ע"י electron-builder)
src/
  api/          קליינט axios + כל קריאות ה-API לפי מודול בבקאנד
  components/   קומפוננטות משותפות (טבלה, עורך שדות דינמיים, דיאלוג אישור, שלד אפליקציה)
  context/      Auth + Notifications (React context)
  hooks/        useFieldDefinitions, useDebouncedValue
  pages/        עמוד לכל מסך/מודול
  types/        טיפוסי TypeScript התואמים לסכימות ה-API של הבקאנד
```

## בדיקות

הבדיקות רצות ב-[Vitest](https://vitest.dev) עם jsdom ו-Testing Library, והקבצים יושבים ליד הקוד
שהם בודקים (`*.test.tsx`). קריאות ה-API מוחלפות ב-mock (`vi.mock('../api/endpoints')`), כך
שהבדיקות לא צריכות שרת. `src/test/render.tsx` מספק `renderWithProviders` שעוטף במסלולים
ובהתראות.

מה מכוסה כרגע: דף הפתיחה, דף רישום המוסד (רישום פתוח ושימוש בהזמנה אישית, כולל ה-honeypot),
דף המוסדות של מנהל-העל, חלון אישור הבקשה (בורר תפקיד), שני דיאלוגי ההוספה וההזמנה, ו-`getPublicAppUrl`.
שאר המסכים עדיין ללא בדיקות.

## הערות טכניות

- ה-JWT נשמר ב-`localStorage` ומצורף אוטומטית לכל בקשה דרך axios interceptor.
- כל השדות המותאמים אישית (`customFields`) נשמרים כמערך `{ k, v }` בהתאם ל-Attribute
  Pattern של הבקאנד — ראו `CLAUDE.md` בריפו של הבקאנד.
- `institutionId` לא נשלח מהפרונטנד במסכים עם התחברות — הוא נגזר מה-JWT בצד השרת. החריג היחיד הוא
  דף `/join` הציבורי, שבו המזהה מגיע מהקישור שהמוסד שלח (הנרשם עדיין לא מחובר).
- זהו MVP "מהיר ופשוט": אין ניהול state library כבד (Redux/Query) — fetch ישיר בכל עמוד.
  אפשר לשדרג ל-React Query בהמשך אם יידרש קאשינג/סנכרון מתקדם יותר.
