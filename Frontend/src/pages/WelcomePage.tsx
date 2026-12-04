import { useState, type FormEvent } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Divider from '@mui/material/Divider';
import Link from '@mui/material/Link';

type JoinRole = 'participant' | 'staff';

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/**
 * Accepts either the bare institution code or the full /join link the
 * institution shared (in which case the role in the link wins if present).
 */
function parseInstitutionInput(raw: string): { institutionId: string; role?: JoinRole } | null {
  const value = raw.trim();
  if (OBJECT_ID.test(value)) return { institutionId: value };
  try {
    const url = new URL(value);
    const institutionId = url.searchParams.get('institution') ?? '';
    if (!OBJECT_ID.test(institutionId)) return null;
    const role = url.searchParams.get('role');
    return { institutionId, role: role === 'staff' ? 'staff' : role === 'participant' ? 'participant' : undefined };
  } catch {
    return null;
  }
}

/**
 * Public landing page: the two ways in for someone without an account.
 * Deliberately has NO list of institutions — a student/staff member must
 * already know their institution's code or link (see Settings), so the
 * platform never exposes which institutions exist.
 */
export function WelcomePage() {
  const navigate = useNavigate();
  const [role, setRole] = useState<JoinRole>('participant');
  const [codeInput, setCodeInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleJoin = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseInstitutionInput(codeInput);
    if (!parsed) {
      setError('הקישור או הקוד אינם תקינים. יש לבקש מהמוסד את קישור ההרשמה.');
      return;
    }
    const params = new URLSearchParams({
      institution: parsed.institutionId,
      role: parsed.role ?? role,
    });
    navigate(`/join?${params.toString()}`);
  };

  return (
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
      <Box sx={{ width: '100%', maxWidth: 440, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Typography variant="h4" sx={{ textAlign: 'center' }}>
          ברוכים הבאים לתלמידע
        </Typography>

        <Paper sx={{ p: 3 }} elevation={3}>
          <Typography variant="h6" sx={{ mb: 0.5 }}>
            בקשת הצטרפות למוסד
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            לתלמידים ולצוות. הבקשה נשלחת למוסד ומחכה לאישור המנהל.
          </Typography>
          <Box
            component="form"
            onSubmit={handleJoin}
            sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
          >
            <ToggleButtonGroup
              exclusive
              fullWidth
              size="small"
              color="primary"
              value={role}
              onChange={(_, v: JoinRole | null) => v && setRole(v)}
            >
              <ToggleButton value="participant">תלמיד/ה</ToggleButton>
              <ToggleButton value="staff">איש/אשת צוות</ToggleButton>
            </ToggleButtonGroup>
            <TextField
              label="קישור ההרשמה של המוסד (או קוד המוסד)"
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value);
                setError(null);
              }}
              error={!!error}
              helperText={error ?? 'את הקישור מקבלים מהמוסד (מנהל המוסד מוצא אותו בהגדרות)'}
              required
              slotProps={{ htmlInput: { dir: 'ltr' } }}
            />
            <Button type="submit" variant="contained" size="large">
              המשך להרשמה
            </Button>
          </Box>
        </Paper>

        <Paper sx={{ p: 3 }} elevation={3}>
          <Typography variant="h6" sx={{ mb: 0.5 }}>
            רישום מוסד חדש
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            פתיחת מוסד חדש במערכת. המוסד יופעל לאחר אישור מנהל המערכת.
          </Typography>
          <Button component={RouterLink} to="/register" variant="outlined" fullWidth size="large">
            רישום מוסד
          </Button>
        </Paper>

        <Divider />
        <Typography variant="body2" sx={{ textAlign: 'center' }}>
          כבר יש לך חשבון?{' '}
          <Link component={RouterLink} to="/login">
            התחברות
          </Link>
        </Typography>
      </Box>
    </Box>
  );
}
