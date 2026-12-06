# Talmyeda Backend

שרת ה-API של **תלמידע**: פלטפורמת SaaS רב-דיירית לניהול מוסדות חינוך (משתתפים, צוות, קבוצות,
בקשות הרשמה, הודעות ושדות מותאמים אישית לכל מוסד). בנוי ב-[NestJS](https://nestjs.com) עם MongoDB (Mongoose).

הסבר מעמיק על הפרויקט: [`docs/README.md`](docs/README.md) · מצב התקדמות: [`PROGRESS.md`](PROGRESS.md) · כללי עבודה: [`CLAUDE.md`](CLAUDE.md).

## הרצה מקומית

```bash
npm install
# יוצרים קובץ .env (ראו "משתני סביבה" למטה)
npm run start:dev      # watch mode, כתובת ברירת מחדל: http://localhost:3000
```

דרוש MongoDB. אפשר Atlas, או מקומי (`mongodb://127.0.0.1:27017/talmyeda`), או `docker compose up`
שמריץ שרת ו-MongoDB יחד.

### מנהל-על ראשון

מנהל-העל (SUPER_ADMIN) הוא תפקיד של הפלטפורמה ואין דרך ליצור אותו מתוך המערכת. לפיתוח מקומי:

```bash
npx ts-node scripts/seed-super-admin.ts [username] [password]
```

ברירת המחדל מוגדרת בסקריפט. **לא להשתמש בה מול מסד נתונים אמיתי.**

## משתני סביבה

| משתנה | חובה | משמעות |
|-------|------|--------|
| `NODE_ENV` | כן | `development` / `production` / `test` |
| `PORT` | כן | ברירת מחדל `3000` |
| `MONGODB_URI` | כן | כתובת החיבור ל-MongoDB |
| `JWT_SECRET` | כן | סוד החתימה של ה-JWT. סודות רק במשתני סביבה, לא בקוד |
| `JWT_EXPIRES_IN` | כן | תוקף הטוקן, למשל `1d` |
| `CORS_ORIGIN` | לא | כתובות הממשק המותרות, מופרדות בפסיק. ברירת מחדל: `http://localhost:5173,http://localhost:5174` |
| `DNS_SERVERS` | לא | עקיפת שרתי DNS, למשל `8.8.8.8,1.1.1.1`, כשהרשת לא תומכת בשאילתות SRV של `mongodb+srv://`. ערכים ריקים או לא תקינים מתעלמים |
| `PUBLIC_APP_URL` | לא (חובה בפרודקשן) | הכתובת הציבורית של הממשק, לקישורים בתוך מיילים. בפרודקשן בלי משתנה זה (וגם בלי `CORS_ORIGIN`) שליחת הזמנה נכשלת במקום לשלוח קישור ל-localhost |
| `TRUST_PROXY` | לא | מספר שרתי proxy שמול האפליקציה (למשל `1`). נדרש מאחורי reverse proxy כדי שהגבלות הקצב לפי IP יחושבו על הלקוח האמיתי ולא על ה-proxy |
| `SMTP_HOST` | לא | שרת SMTP לשליחת מיילים. **בלעדיו מיילים רק נרשמים ביומן השרת ולא נשלחים** |
| `SMTP_PORT` | לא | ברירת מחדל `587` (`465` משתמש ב-TLS) |
| `SMTP_USER`, `SMTP_PASS` | לא | פרטי גישה ל-SMTP |
| `MAIL_FROM` | לא | כתובת השולח, למשל `"Talmyeda <no-reply@your-domain>"` |

המיילים משמשים להזמנת מוסד חדש (`POST /platform/institutions/invite`). פירוט ב-
[`docs/17-onboarding-and-invitations.md`](docs/17-onboarding-and-invitations.md).

## פקודות

```bash
npm run build            # קומפילציה
npm run lint             # ESLint (עם --fix)
npm test                 # בדיקות unit
npm run test:e2e         # עולה בלי לקרוס, בלי מסד נתונים אמיתי
npm run test:integration # בדיקות אמיתיות מול MongoDB בזיכרון (mongodb-memory-server)
npm run test:cov         # כיסוי
npm run start:prod       # הרצת הגרסה המהודרת (node dist/main)
```

`test:integration` **חובה** לפני push של שינוי בסכימות, בשאילתות או בקשרי מפתח בין ישויות.
הוא תפס כבר שלושה באגים קריטיים שבדיקות unit עם mock לא ראו (ראו `PROGRESS.md`).

## עקרונות שאסור להפר

- **Multi-tenant:** כל שאילתה עסקית מסוננת ב-`institutionId`, והוא מגיע מה-JWT בלבד, לעולם לא מגוף הבקשה
  (החריג המתועד היחיד: הגשת בקשת הרשמה ציבורית).
- `User` הוא אימות בלבד. `Participant` ו-`Staff` הם הדאטה העסקית.
- `customFields` הוא תמיד מערך `[{ k, v }]`.
- שדות ObjectId בסכימה: `SchemaTypes.ObjectId`, לא `Types.ObjectId`.
- סודות לא נכנסים לקוד או ל-git.

הפירוט המלא ב-[`CLAUDE.md`](CLAUDE.md).

## מבנה

```
src/
  common/        enums, decorators, guards, פילטרים, כלים משותפים
  config/        קונפיגורציה ולידציית משתני סביבה
  modules/       auth, users, institutions, registration-requests, participants, staff,
                 groups, field-definitions, field-options, messages, mail, ...
test/integration/  בדיקות מול MongoDB אמיתי בזיכרון
scripts/         כלי עזר לפיתוח (seed-super-admin)
docs/            תיעוד מעמיק
```
