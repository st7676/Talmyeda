import { Link as RouterLink } from 'react-router-dom';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';

/**
 * Public landing page for students/staff without an account.
 *
 * There is nothing to type here: the institution sends each person their own
 * registration link (one for students, one for staff — see Settings), and
 * opening that link goes straight to /join for the right institution and
 * role. Institution registration is not offered here either — /register is
 * shared directly by the SUPER_ADMIN. The platform deliberately exposes no
 * list of institutions.
 */
export function WelcomePage() {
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
          <Typography variant="h6" sx={{ mb: 1 }}>
            הצטרפות למוסד
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            כדי להירשם, יש ללחוץ על קישור ההרשמה שהמוסד שלכם שלח לכם: קישור אחד לתלמידים ואחד
            לצוות.
          </Typography>
          <Typography variant="body2" color="text.secondary">
            אין לכם קישור? פנו למוסד וביקשו אותו. הבקשה שלכם תחכה לאישור מנהל המוסד.
          </Typography>
        </Paper>

        <Box sx={{ textAlign: 'center' }}>
          <Button component={RouterLink} to="/login" variant="outlined">
            כבר יש לי חשבון, להתחברות
          </Button>
        </Box>
      </Box>
    </Box>
  );
}
