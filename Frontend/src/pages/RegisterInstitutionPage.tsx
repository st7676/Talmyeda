import { useEffect, useState, type FormEvent } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import CircularProgress from '@mui/material/CircularProgress';
import Link from '@mui/material/Link';
import { institutionsApi } from '../api/endpoints';
import { getErrorMessage } from '../api/client';
import type { ContactPerson } from '../types';
import { PasswordField } from '../components/PasswordField';

/**
 * Two ways in:
 * - `/register` — open self-registration; the institution waits for approval.
 * - `/register?invite=<token>` — the personal link the platform operator
 *   emailed. It is tied to one specific institution (already created by the
 *   operator), so the owner only picks admin credentials and the institution
 *   becomes active immediately.
 */
export function RegisterInstitutionPage() {
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite');

  const [inviteName, setInviteName] = useState<string | null>(null);
  const [inviteLoading, setInviteLoading] = useState(!!inviteToken);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [institutionName, setInstitutionName] = useState('');
  const [contactPerson, setContactPerson] = useState<ContactPerson>({
    name: '',
    role: '',
    phone: '',
    email: '',
  });
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  // Honeypot — see institutionsApi.register.
  const [website, setWebsite] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!inviteToken) return;
    institutionsApi
      .getInvite(inviteToken)
      .then((r) => setInviteName(r.institutionName))
      .catch(() =>
        setInviteError('הקישור אינו תקף או שפג תוקפו. יש לבקש ממנהל המערכת קישור הזמנה חדש.'),
      )
      .finally(() => setInviteLoading(false));
  }, [inviteToken]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (adminPassword.length < 8) {
      setError('הסיסמה חייבת לכלול לפחות 8 תווים');
      return;
    }
    if (adminPassword !== confirm) {
      setError('אימות הסיסמה אינו תואם');
      return;
    }
    setLoading(true);
    try {
      if (inviteToken) {
        await institutionsApi.claimInvite(inviteToken, adminUsername, adminPassword);
      } else {
        const contact = {
          name: contactPerson.name.trim(),
          role: contactPerson.role.trim(),
          phone: contactPerson.phone.trim(),
          email: contactPerson.email.trim(),
        };
        if (Object.values(contact).some((value) => !value)) {
          setError('יש למלא את כל פרטי איש הקשר');
          return;
        }
        await institutionsApi.register(
          institutionName,
          adminUsername,
          adminPassword,
          contact,
          website,
        );
      }
      setDone(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const shell = (children: React.ReactNode) => (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.default',
        p: 2,
      }}
    >
      <Paper sx={{ p: 4, width: 400 }} elevation={3}>
        {children}
      </Paper>
    </Box>
  );

  if (inviteToken && inviteLoading) {
    return shell(<CircularProgress sx={{ display: 'block', mx: 'auto' }} />);
  }

  if (inviteToken && inviteError) {
    return shell(
      <>
        <Alert severity="error" sx={{ mb: 3 }}>
          {inviteError}
        </Alert>
        <Button component={RouterLink} to="/login" variant="outlined" fullWidth>
          למסך ההתחברות
        </Button>
      </>,
    );
  }

  if (done) {
    return shell(
      inviteToken ? (
        <>
          <Typography variant="h5" sx={{ mb: 2, textAlign: 'center' }}>
            המוסד הופעל
          </Typography>
          <Alert severity="success" sx={{ mb: 3 }}>
            המוסד "{inviteName}" פעיל. אפשר להתחבר עכשיו עם שם המשתמש והסיסמה שבחרתם.
          </Alert>
          <Button component={RouterLink} to="/login" variant="contained" fullWidth>
            להתחברות
          </Button>
        </>
      ) : (
        <>
          <Typography variant="h5" sx={{ mb: 2, textAlign: 'center' }}>
            הבקשה נשלחה בהצלחה
          </Typography>
          <Alert severity="info" sx={{ mb: 3 }}>
            רישום המוסד ממתין לאישור מנהל המערכת. לאחר האישור תוכלו להתחבר עם שם המשתמש
            והסיסמה שהגדרתם.
          </Alert>
          <Button component={RouterLink} to="/login" variant="contained" fullWidth>
            חזרה למסך ההתחברות
          </Button>
        </>
      ),
    );
  }

  return shell(
    <>
      <Typography variant="h5" sx={{ mb: 1, textAlign: 'center' }}>
        {inviteToken ? 'הפעלת המוסד' : 'רישום מוסד חדש'}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3, textAlign: 'center' }}>
        {inviteToken
          ? `הוזמנתם להצטרף למערכת תלמידע. בחרו שם משתמש וסיסמה למנהל המוסד.`
          : 'פתיחת מוסד חדש במערכת תלמידע'}
      </Typography>
      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
      >
        {error && <Alert severity="error">{error}</Alert>}
        {inviteToken ? (
          <TextField label="שם המוסד" value={inviteName ?? ''} disabled />
        ) : (
          <TextField
            label="שם המוסד"
            value={institutionName}
            onChange={(e) => setInstitutionName(e.target.value)}
            autoFocus
            required
          />
        )}
        {!inviteToken && (
          <>
            <TextField
              label="שם איש הקשר"
              value={contactPerson.name}
              onChange={(e) => setContactPerson({ ...contactPerson, name: e.target.value })}
              required
            />
            <TextField
              label="תפקיד איש הקשר"
              value={contactPerson.role}
              onChange={(e) => setContactPerson({ ...contactPerson, role: e.target.value })}
              required
            />
            <TextField
              label="טלפון איש הקשר"
              type="tel"
              value={contactPerson.phone}
              onChange={(e) => setContactPerson({ ...contactPerson, phone: e.target.value })}
              required
              slotProps={{ htmlInput: { dir: 'ltr' } }}
            />
            <TextField
              label='דוא"ל איש הקשר'
              type="email"
              value={contactPerson.email}
              onChange={(e) => setContactPerson({ ...contactPerson, email: e.target.value })}
              required
              slotProps={{ htmlInput: { dir: 'ltr' } }}
            />
          </>
        )}
        <TextField
          label="שם משתמש למנהל"
          value={adminUsername}
          onChange={(e) => setAdminUsername(e.target.value)}
          autoFocus={!!inviteToken}
          required
        />
        <PasswordField
          label="סיסמה"
          value={adminPassword}
          onChange={(e) => setAdminPassword(e.target.value)}
          required
          helperText="לפחות 8 תווים"
        />
        <PasswordField
          label="אימות סיסמה"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
        />
        {!inviteToken && (
          /* Honeypot: invisible to people and skipped by keyboard/screen readers. */
          <Box
            aria-hidden
            sx={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}
          >
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </Box>
        )}
        <Button type="submit" variant="contained" size="large" disabled={loading}>
          {loading ? (
            <CircularProgress size={24} />
          ) : inviteToken ? (
            'הפעלת המוסד'
          ) : (
            'רישום מוסד'
          )}
        </Button>
        <Typography variant="body2" sx={{ textAlign: 'center' }}>
          כבר רשומים?{' '}
          <Link component={RouterLink} to="/login">
            התחברות
          </Link>
        </Typography>
      </Box>
    </>,
  );
}
