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
  onCreated: () => void;
}

/** SUPER_ADMIN adds an institution directly — created Active, no approval queue. */
export function AddInstitutionDialog({ open, onClose, onCreated }: Props) {
  const [institutionName, setInstitutionName] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const reset = () => {
    setInstitutionName('');
    setAdminUsername('');
    setAdminPassword('');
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
    if (adminPassword.length < 8) {
      setError('הסיסמה חייבת לכלול לפחות 8 תווים');
      return;
    }
    setLoading(true);
    try {
      await platformApi.createInstitution(institutionName.trim(), adminUsername.trim(), adminPassword);
      reset();
      onCreated();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} fullWidth maxWidth="xs">
      <form onSubmit={handleSubmit}>
        <DialogTitle>הוספת מוסד</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          <Alert severity="info">
            המוסד ייווצר מיד במצב "פעיל", ללא שלב אישור. המנהל יוכל להתחבר מיד עם הפרטים שתגדיר/י.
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
            label="שם משתמש למנהל"
            value={adminUsername}
            onChange={(e) => setAdminUsername(e.target.value)}
            required
          />
          <TextField
            label="סיסמה למנהל"
            type="password"
            value={adminPassword}
            onChange={(e) => setAdminPassword(e.target.value)}
            required
            helperText="לפחות 8 תווים"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose} disabled={loading}>
            ביטול
          </Button>
          <Button type="submit" variant="contained" disabled={loading}>
            {loading ? <CircularProgress size={22} /> : 'הוספה'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
