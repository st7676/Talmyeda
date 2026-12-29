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
import type { ContactPerson } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  /** `mode` is 'smtp' when really delivered, 'log' when the server has no SMTP configured. */
  onSent: (mode: 'smtp' | 'log') => void;
}

/** SUPER_ADMIN invites an institution: it is created (Invited) and its owner gets a personal link. */
export function InviteInstitutionDialog({ open, onClose, onSent }: Props) {
  const [email, setEmail] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [contactPerson, setContactPerson] = useState<ContactPerson>({
    name: '',
    role: '',
    phone: '',
    email: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const reset = () => {
    setEmail('');
    setInstitutionName('');
    setContactPerson({ name: '', role: '', phone: '', email: '' });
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
      const contact = {
        name: contactPerson.name.trim(),
        role: contactPerson.role.trim(),
        phone: contactPerson.phone.trim(),
        email: email.trim(),
      };
      const { mode } = await platformApi.inviteInstitution(
        email.trim(),
        institutionName.trim(),
        contact,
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
        <DialogTitle>הזמנת מוסד</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          <Alert severity="info">
            המוסד ייווצר במצב "הוזמן", ובעליו יקבלו מייל עם קישור אישי וחד-פעמי (תקף ל-14 ימים). דרכו הם
            יבחרו שם משתמש וסיסמה, והמוסד יופעל מיד, בלי שלב אישור נוסף.
          </Alert>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label="שם המוסד"
            value={institutionName}
            onChange={(e) => setInstitutionName(e.target.value)}
            autoFocus
            required
          />
          <TextField
            label='דוא"ל איש הקשר (לשם תישלח ההזמנה)'
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            slotProps={{ htmlInput: { dir: 'ltr' } }}
          />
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
