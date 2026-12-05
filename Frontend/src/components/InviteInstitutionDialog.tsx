import { useState, type FormEvent } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import CircularProgress from '@mui/material/CircularProgress';
import { platformApi } from '../api/endpoints';
import { getErrorMessage } from '../api/client';

interface Props {
  open: boolean;
  onClose: () => void;
  /** `mode` is 'smtp' when really delivered, 'log' when the server has no SMTP configured. */
  onSent: (mode: 'smtp' | 'log') => void;
}

/** SUPER_ADMIN emails an institution the link to the registration page. */
export function InviteInstitutionDialog({ open, onClose, onSent }: Props) {
  const [email, setEmail] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const reset = () => {
    setEmail('');
    setInstitutionName('');
    setError(null);
  };

  const handleClose = () => {
    if (loading) return;
    reset();
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { mode } = await platformApi.inviteInstitution(
        email.trim(),
        institutionName.trim() || undefined,
      );
      reset();
      onSent(mode);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} fullWidth maxWidth="xs">
      <form onSubmit={handleSubmit}>
        <DialogTitle>שליחת הזמנה להרשמה</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          <Alert severity="info">
            המוסד יקבל מייל עם קישור לדף רישום מוסד חדש. לאחר שיירשם, המוסד יחכה לאישורך.
          </Alert>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label="כתובת מייל של המוסד"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
            required
            slotProps={{ htmlInput: { dir: 'ltr' } }}
          />
          <TextField
            label="שם המוסד (לא חובה, לפנייה אישית)"
            value={institutionName}
            onChange={(e) => setInstitutionName(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose} disabled={loading}>
            ביטול
          </Button>
          <Button type="submit" variant="contained" disabled={loading}>
            {loading ? <CircularProgress size={22} /> : 'שליחה'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
