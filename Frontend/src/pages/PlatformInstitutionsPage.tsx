import DeleteIcon from '@mui/icons-material/Delete';
import { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Paper from '@mui/material/Paper';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import InputAdornment from '@mui/material/InputAdornment';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import CheckIcon from '@mui/icons-material/Check';
import BlockIcon from '@mui/icons-material/Block';
import ReplayIcon from '@mui/icons-material/Replay';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import Divider from '@mui/material/Divider';
import { DataTable, type Column } from '../components/DataTable';
import { ContactPersonPopover } from '../components/ContactPersonPopover';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { AddInstitutionDialog } from '../components/AddInstitutionDialog';
import { InviteInstitutionDialog } from '../components/InviteInstitutionDialog';
import { platformApi } from '../api/endpoints';
import { getErrorMessage } from '../api/client';
import { useNotify } from '../context/NotificationContext';
import { getPublicAppUrl } from '../utils/publicAppUrl';
import type { Institution } from '../types';
import { InstitutionStatus } from '../types';

const statusColor: Record<InstitutionStatus, 'warning' | 'success' | 'default' | 'error' | 'info'> = {
  [InstitutionStatus.Invited]: 'info',
  [InstitutionStatus.Pending]: 'warning',
  [InstitutionStatus.Active]: 'success',
  [InstitutionStatus.Suspended]: 'default',
  [InstitutionStatus.Rejected]: 'error',
};

const statusLabel: Record<InstitutionStatus, string> = {
  [InstitutionStatus.Invited]: 'הוזמן',
  [InstitutionStatus.Pending]: 'ממתין לאישור',
  [InstitutionStatus.Active]: 'פעיל',
  [InstitutionStatus.Suspended]: 'מושהה',
  [InstitutionStatus.Rejected]: 'נדחה',
};

type DeletePreview = {
  institutionName: string;
  linkedUserCount: number;
  users: Array<{ username: string; role: string; status: string }>;
  categories: Array<{ label: string; count: number }>;
};

type ConfirmAction = {
  type: 'approve' | 'suspend' | 'reactivate' | 'reject' | 'delete';
  institution: Institution;
  preview?: DeletePreview;
};

export function PlatformInstitutionsPage() {
  const notify = useNotify();
  const [items, setItems] = useState<Institution[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(20);
  const [status, setStatus] = useState<InstitutionStatus | ''>('');
  const [loading, setLoading] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);

  const publicAppUrl = getPublicAppUrl();
  const registrationLink = publicAppUrl ? `${publicAppUrl}/register` : null;

  const copyRegistrationLink = () => {
    if (!registrationLink) return;
    void navigator.clipboard.writeText(registrationLink);
    notify('הקישור הועתק', 'success');
  };

  const load = () => {
    setLoading(true);
    platformApi
      .listInstitutions({ page: page + 1, limit, status: status || undefined })
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
      })
      .catch((err) => notify(getErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(load, [page, limit, status]);

  const actionLabels: Record<ConfirmAction['type'], { title: string; confirm: string; danger?: boolean }> = {
    approve: { title: 'אישור מוסד', confirm: 'אישור' },
    suspend: { title: 'השהיית מוסד', confirm: 'השהיה', danger: true },
    reactivate: { title: 'הפעלת מוסד מחדש', confirm: 'הפעלה מחדש' },
    reject: { title: 'דחיית מוסד', confirm: 'דחייה', danger: true },
    delete: { title: 'מחיקת מוסד', confirm: 'מחק', danger: true },
  };

  const handleConfirm = async () => {
    if (!confirmAction) return;
    try {
      const fn = {
        approve: platformApi.approve,
        suspend: platformApi.suspend,
        reactivate: platformApi.reactivate,
        reject: platformApi.reject,
        delete: platformApi.deleteInstitution,
      }[confirmAction.type];
      await fn(confirmAction.institution._id);
      notify(confirmAction.type === 'delete' ? 'המוסד והנתונים שלו נמחקו' : 'הפעולה בוצעה', 'success');
      load();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const notifyInviteResult = (mode: 'smtp' | 'log') => {
    if (mode === 'smtp') {
      notify('ההזמנה נשלחה במייל', 'success');
    } else {
      notify(
        'השרת לא מוגדר לשליחת מיילים (SMTP), ולכן ההודעה נרשמה ביומן השרת בלבד ולא נשלחה בפועל',
        'warning',
      );
    }
  };

  const resendInvite = async (row: Institution) => {
    try {
      const { mode } = await platformApi.resendInvite(row._id);
      notifyInviteResult(mode);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const requestDelete = async (row: Institution) => {
    try {
      const preview = await platformApi.getDeletePreview(row._id);
      setConfirmAction({
        type: 'delete',
        institution: row,
        preview,
      });
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const columns: Column<Institution>[] = [
    {
      key: 'name',
      label: 'שם המוסד',
      render: (r) =>
        r.status === InstitutionStatus.Invited && r.inviteEmail ? (
          <>
            {r.name}
            <Typography variant="caption" color="text.secondary" component="div" dir="ltr" sx={{ textAlign: 'right' }}>
              {r.inviteEmail}
            </Typography>
          </>
        ) : (
          r.name
        ),
    },
    {
      key: 'contactPerson',
      label: 'איש קשר',
      render: (r) => <ContactPersonPopover contact={r.contactPerson} />,
    },
    {
      key: 'status',
      label: 'סטטוס',
      render: (r) => <Chip size="small" label={statusLabel[r.status]} color={statusColor[r.status]} />,
    },
    {
      key: 'createdAt',
      label: 'תאריך רישום',
      width: '14%',
      render: (r) => new Date(r.createdAt).toLocaleDateString('he-IL'),
    },
  ];

  return (
    <Box>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 2,
          mb: 2,
        }}
      >
        <Typography variant="h4">ניהול מוסדות (מנהל-על)</Typography>
        <Button startIcon={<AddIcon />} variant="contained" onClick={() => setAddOpen(true)}>
          הוספת מוסד
        </Button>
      </Box>

      {/*
        Real request handled here: institution signup is no longer
        discoverable from the shared /login page (any visitor, mostly
        students/staff, used to see it there — removed in an earlier
        change). Now the only way a new institution finds /register is if
        the SUPER_ADMIN proactively sends them this link — same
        copy-a-shareable-link pattern already used for the student/staff
        join links in Settings.
      */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 1 }}>
          <Typography variant="h6">קישור לרישום מוסד חדש</Typography>
          <Button
            size="small"
            variant="outlined"
            startIcon={<EmailOutlinedIcon />}
            onClick={() => setInviteOpen(true)}
          >
            הזמנת מוסד במייל
          </Button>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          הקישור הזה כבר לא מופיע במסך ההתחברות — יש לשלוח אותו ישירות למוסד שרוצה להצטרף
          למערכת. המוסד יירשם במצב "ממתין לאישור" ויופיע ברשימה למטה.
        </Typography>
        {registrationLink ? (
          <TextField
            value={registrationLink}
            fullWidth
            size="small"
            slotProps={{
              input: {
                readOnly: true,
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton onClick={copyRegistrationLink} size="small" title="העתקת קישור">
                      <ContentCopyIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />
        ) : (
          <Alert severity="warning">
            אי אפשר להציג קישור שיתופי מתוך אפליקציית הדסקטופ (הוא לא נגיש דרך דפדפן חיצוני).
            כדי לקבל קישור אמיתי, יש להגדיר את משתנה הסביבה <code>VITE_PUBLIC_APP_URL</code>{' '}
            בעת בניית האפליקציה לכתובת שבה הפרונטנד מתארח כאתר רגיל.
          </Alert>
        )}
      </Paper>

      <DataTable
        columns={columns}
        rows={items}
        rowKey={(r) => r._id}
        total={total}
        page={page}
        limit={limit}
        loading={loading}
        tableLayout="auto"
        actionsWidth="18%"
        trailingActionsLabel="מחיקה"
        trailingActionsWidth="12%"
        onPageChange={setPage}
        onLimitChange={(l) => {
          setLimit(l);
          setPage(0);
        }}
        toolbar={
          <TextField
            select
            size="small"
            label="סטטוס"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as InstitutionStatus | '');
              setPage(0);
            }}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="">הכל</MenuItem>
            <MenuItem value={InstitutionStatus.Invited}>הוזמן</MenuItem>
            <MenuItem value={InstitutionStatus.Pending}>ממתין לאישור</MenuItem>
            <MenuItem value={InstitutionStatus.Active}>פעיל</MenuItem>
            <MenuItem value={InstitutionStatus.Suspended}>מושהה</MenuItem>
            <MenuItem value={InstitutionStatus.Rejected}>נדחה</MenuItem>
          </TextField>
        }
        actions={(row) => (
          <Stack direction="row" spacing={0.5}>
            {row.status === InstitutionStatus.Invited && (
              <Button
                size="small"
                startIcon={<EmailOutlinedIcon />}
                onClick={() => void resendInvite(row)}
              >
                שליחה חוזרת
              </Button>
            )}
            {row.status === InstitutionStatus.Pending && (
              <>
                <Button
                  size="small"
                  color="success"
                  startIcon={<CheckIcon />}
                  onClick={() => setConfirmAction({ type: 'approve', institution: row })}
                >
                  אישור
                </Button>
                <Button
                  size="small"
                  color="error"
                  startIcon={<CloseIcon />}
                  onClick={() => setConfirmAction({ type: 'reject', institution: row })}
                >
                  דחייה
                </Button>
              </>
            )}
            {row.status === InstitutionStatus.Active && (
              <Button
                size="small"
                color="warning"
                startIcon={<BlockIcon />}
                onClick={() => setConfirmAction({ type: 'suspend', institution: row })}
              >
                השהיה
              </Button>
            )}
            {row.status === InstitutionStatus.Suspended && (
              <Button
                size="small"
                color="success"
                startIcon={<ReplayIcon />}
                onClick={() => setConfirmAction({ type: 'reactivate', institution: row })}
              >
                הפעלה מחדש
              </Button>
            )}
          </Stack>
        )}
        trailingActions={(row) => (
          <Button
            size="small"
            color="error"
            startIcon={<DeleteIcon />}
            onClick={() => void requestDelete(row)}
            sx={{ px: { xs: 0.5, sm: 1 } }}
          >
            מחיקה
          </Button>
        )}
      />

      <AddInstitutionDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={() => {
          setAddOpen(false);
          notify('המוסד נוצר והוא פעיל', 'success');
          load();
        }}
      />

      <InviteInstitutionDialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        onSent={(mode) => {
          setInviteOpen(false);
          notifyInviteResult(mode);
          load();
        }}
      />

      <ConfirmDialog
        open={!!confirmAction}
        title={confirmAction ? actionLabels[confirmAction.type].title : ''}
        description={
          confirmAction
            ? confirmAction.type === 'delete'
              ? confirmAction.preview?.linkedUserCount && confirmAction.preview.linkedUserCount > 0
                ? `מוסד: "${confirmAction.institution.name}"\n\nפעולת המחיקה תמחק את המוסד ואת כל המשתמשים והנתונים המקושרים אליו (${confirmAction.preview.linkedUserCount} משתמשים).`
                : `מוסד: "${confirmAction.institution.name}"\n\nלמוסד אין משתמשים מחוברים. האם למחוק אותו?`
              : `מוסד: "${confirmAction.institution.name}"`
            : ''
        }
        confirmLabel={confirmAction ? actionLabels[confirmAction.type].confirm : ''}
        danger={confirmAction ? actionLabels[confirmAction.type].danger : false}
        secondaryActionLabel={confirmAction?.type === 'delete' ? 'צפייה בנתונים שיימחקו' : undefined}
        onSecondaryAction={confirmAction?.type === 'delete' ? () => setPreviewOpen(true) : undefined}
        onConfirm={handleConfirm}
        onClose={() => setConfirmAction(null)}
      />

      <Dialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>נתונים שיימחקו עם המוסד</DialogTitle>
        <DialogContent>
          <Typography variant="body1" sx={{ mb: 2 }}>
            מוסד: "{confirmAction?.preview?.institutionName ?? confirmAction?.institution.name}"
          </Typography>

          {confirmAction?.preview?.categories.map((category) => (
            <Typography key={category.label} variant="body2">
              {category.label}: {category.count}
            </Typography>
          ))}

          {(confirmAction?.preview?.categories.length ?? 0) === 0 && (
            <Typography variant="body2" color="text.secondary">
              אין נתונים נוספים משויכים למוסד.
            </Typography>
          )}

          <Divider sx={{ my: 2 }} />

          <Typography variant="subtitle1" sx={{ mb: 1 }}>
            משתמשים ({confirmAction?.preview?.linkedUserCount ?? 0})
          </Typography>
          {(confirmAction?.preview?.users ?? []).length > 0 ? (
            <List dense disablePadding>
              {(confirmAction?.preview?.users ?? []).map((user) => (
                <ListItem key={`${user.username}-${user.role}`} disableGutters>
                  <Typography variant="body2">
                    {user.username} — {user.role} — {user.status}
                  </Typography>
                </ListItem>
              ))}
            </List>
          ) : (
            <Typography variant="body2" color="text.secondary">
              אין משתמשים מחוברים למוסד.
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPreviewOpen(false)}>סגור</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
