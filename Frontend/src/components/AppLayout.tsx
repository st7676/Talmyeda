import { useEffect, useState } from 'react';
import { Outlet, useNavigate, useLocation, Link as RouterLink } from 'react-router-dom';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import Drawer from '@mui/material/Drawer';
import List from '@mui/material/List';
import ListSubheader from '@mui/material/ListSubheader';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import IconButton from '@mui/material/IconButton';
import ButtonBase from '@mui/material/ButtonBase';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import Avatar from '@mui/material/Avatar';
import Tooltip from '@mui/material/Tooltip';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import MenuIcon from '@mui/icons-material/Menu';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import DashboardIcon from '@mui/icons-material/Dashboard';
import PersonIcon from '@mui/icons-material/Person';
import GroupIcon from '@mui/icons-material/Group';
import BadgeIcon from '@mui/icons-material/Badge';
import Diversity3Icon from '@mui/icons-material/Diversity3';
import HowToRegIcon from '@mui/icons-material/HowToReg';
import TuneIcon from '@mui/icons-material/Tune';
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts';
import SettingsIcon from '@mui/icons-material/Settings';
import DomainIcon from '@mui/icons-material/Domain';
import MailIcon from '@mui/icons-material/Mail';
import LogoutIcon from '@mui/icons-material/Logout';
import LockResetIcon from '@mui/icons-material/LockReset';
import { useAuth } from '../context/AuthContext';
import { Role } from '../types';
import type { User } from '../types';
import { usersApi, participantsApi, staffApi } from '../api/endpoints';
import type { ReactNode } from 'react';

const drawerWidth = 'clamp(220px, 18vw, 280px)';

interface NavItem {
  label: string;
  path: string;
  icon: ReactNode;
  roles: Role[];
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const navSections: NavSection[] = [
  {
    title: 'ראשי',
    items: [
      { label: 'לוח בקרה', path: '/', icon: <DashboardIcon />, roles: [Role.Admin, Role.Staff, Role.Participant] },
      { label: 'הפרופיל שלי', path: '/my-profile', icon: <PersonIcon />, roles: [Role.Participant, Role.Staff] },
      {
        label: 'הודעות',
        path: '/messages',
        icon: <MailIcon />,
        roles: [Role.Admin, Role.Staff, Role.Participant],
      },
    ],
  },
  {
    title: 'ניהול אנשים',
    items: [
      { label: 'משתתפים', path: '/participants', icon: <GroupIcon />, roles: [Role.Admin, Role.Staff] },
      { label: 'צוות', path: '/staff', icon: <BadgeIcon />, roles: [Role.Admin] },
      { label: 'קבוצות', path: '/groups', icon: <Diversity3Icon />, roles: [Role.Admin, Role.Staff] },
      { label: 'בקשות הרשמה', path: '/registration-requests', icon: <HowToRegIcon />, roles: [Role.Admin] },
    ],
  },
  {
    title: 'הגדרות מערכת',
    items: [
      { label: 'שדות מותאמים', path: '/field-definitions', icon: <TuneIcon />, roles: [Role.Admin] },
      { label: 'משתמשים', path: '/users', icon: <ManageAccountsIcon />, roles: [Role.Admin] },
      { label: 'הגדרות מוסד', path: '/settings', icon: <SettingsIcon />, roles: [Role.Admin] },
    ],
  },
  {
    title: 'ניהול פלטפורמה',
    items: [
      {
        label: 'מוסדות',
        path: '/platform/institutions',
        icon: <DomainIcon />,
        roles: [Role.SuperAdmin],
      },
    ],
  },
];

const roleLabel: Record<Role, string> = {
  [Role.SuperAdmin]: 'מנהל כללי',
  [Role.Admin]: 'מנהל',
  [Role.Staff]: 'צוות',
  [Role.Participant]: '',
};

export function AppLayout() {
  const [open, setOpen] = useState(true);
  const { claims, logout } = useAuth();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [accountMenuAnchor, setAccountMenuAnchor] = useState<HTMLElement | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const claimSub = claims?.sub;
  const claimRole = claims?.role;

  useEffect(() => {
    if (!claimSub || !claimRole) return;
    let active = true;

    usersApi
      .me()
      .then(async (user) => {
        let name = '';
        try {
          if (user.role === Role.Staff && user.staffId) {
            const staff = await staffApi.get(user.staffId);
            name = `${staff.firstName} ${staff.lastName}`.trim();
          } else if (user.role === Role.Participant && user.participantId) {
            const participant = await participantsApi.get(user.participantId);
            name = `${participant.firstName} ${participant.lastName}`.trim();
          }
        } catch {
          // The account username remains available if a linked profile cannot be loaded.
        }

        if (active) {
          setCurrentUser(user);
          setDisplayName(name);
        }
      })
      .catch(() => {
        if (active) {
          setCurrentUser(null);
          setDisplayName('');
        }
      });

    return () => {
      active = false;
    };
  }, [claimSub, claimRole]);

  useEffect(() => {
    const handleProfileUpdated = (event: Event) => {
      const { displayName: updatedName } = (event as CustomEvent<{ displayName: string }>).detail;
      if (updatedName) setDisplayName(updatedName);
    };

    window.addEventListener('talmyeda:profile-updated', handleProfileUpdated);
    return () => window.removeEventListener('talmyeda:profile-updated', handleProfileUpdated);
  }, []);

  const visibleSections = navSections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => !claims || item.roles.includes(claims.role)),
    }))
    .filter((section) => section.items.length > 0);

  const handleLogout = () => {
    setAccountMenuAnchor(null);
    logout();
    navigate('/login');
  };

  const handleAccountMenuClose = () => setAccountMenuAnchor(null);
  const accountRole = currentUser?.role ?? claims?.role;
  const accountRoleLabel = accountRole ? roleLabel[accountRole] : '';
  const accountLabel = displayName || accountRoleLabel || currentUser?.username || 'משתמש';
  const accountSubtitle = displayName
    ? accountRoleLabel
    : accountRoleLabel
      ? currentUser?.username
      : '';

  return (
    <Box sx={{ display: 'flex' }}>
      <AppBar
        position="fixed"
        sx={{
          zIndex: (t) => t.zIndex.drawer + 1,
          borderRadius: '0 0 14px 14px',
          boxShadow: '0 3px 14px rgba(10, 68, 83, 0.18)',
        }}
      >
        <Toolbar sx={{ minHeight: 'clamp(56px, 8vh, 72px)', gap: 'clamp(4px, 0.5vw, 8px)' }}>
          <Tooltip title={open ? 'סגירת סרגל הניווט' : 'פתיחת סרגל הניווט'}>
            <IconButton
              color="inherit"
              aria-label={open ? 'סגירת סרגל הניווט' : 'פתיחת סרגל הניווט'}
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              <MenuIcon />
            </IconButton>
          </Tooltip>

          <Box sx={{ flexGrow: 1 }} />
          {claims && (
            <>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.5, sm: 1.5 } }}>
                <ButtonBase
                  id="account-menu-button"
                  aria-label={`פרטי משתמש: ${accountLabel}`}
                  aria-haspopup="menu"
                  aria-expanded={Boolean(accountMenuAnchor)}
                  onClick={(event) => setAccountMenuAnchor(event.currentTarget)}
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: { xs: 0.5, sm: 1 },
                    borderRadius: 3,
                    px: { xs: 0.5, sm: 1 },
                    py: 0.5,
                    color: 'inherit',
                    textAlign: 'right',
                    transition: 'background-color 160ms ease',
                    '&:hover': { bgcolor: 'rgba(255,255,255,0.12)' },
                    '&:focus-visible': { outline: '2px solid', outlineColor: 'secondary.light' },
                  }}
                >
                  <Avatar
                    sx={{
                      width: { xs: 34, sm: 38 },
                      height: { xs: 34, sm: 38 },
                      bgcolor: 'primary.light',
                      color: 'common.white',
                      border: '1px solid rgba(255,255,255,0.5)',
                      fontSize: '0.95rem',
                      fontWeight: 700,
                    }}
                  >
                    {displayName.charAt(0) || currentUser?.username.charAt(0) || accountLabel.charAt(0)}
                  </Avatar>
                  <Box sx={{ minWidth: 0, maxWidth: { xs: 96, sm: 190 } }}>
                    <Typography
                      variant="body2"
                      noWrap
                      sx={{ fontWeight: 700, lineHeight: 1.35, fontSize: { xs: '0.72rem', sm: '0.875rem' } }}
                    >
                      {accountLabel}
                    </Typography>
                    {accountSubtitle && (
                      <Typography
                        variant="caption"
                        noWrap
                        sx={{ display: 'block', opacity: 0.78, fontSize: { xs: '0.62rem', sm: '0.75rem' } }}
                      >
                        {accountSubtitle}
                      </Typography>
                    )}
                  </Box>
                  <ExpandMoreIcon sx={{ fontSize: { xs: 16, sm: 19 }, opacity: 0.85 }} />
                </ButtonBase>

                <ButtonBase
                  component={RouterLink}
                  to="/"
                  aria-label="תלמידע — מעבר לדף הבית"
                  sx={{
                    display: 'inline-flex',
                    borderRadius: 2,
                    px: 1.25,
                    py: 0.75,
                    color: 'inherit',
                    textAlign: 'right',
                    transition: 'background-color 160ms ease',
                    '&:hover': { bgcolor: 'rgba(255,255,255,0.12)' },
                    '&:focus-visible': { outline: '2px solid', outlineColor: 'secondary.light' },
                  }}
                >
                  <Typography variant="h6" noWrap sx={{ fontWeight: 800, letterSpacing: 0.2 }}>
                    תלמידע
                  </Typography>
                </ButtonBase>
              </Box>

              <Menu
                anchorEl={accountMenuAnchor}
                open={Boolean(accountMenuAnchor)}
                onClose={handleAccountMenuClose}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                transformOrigin={{ vertical: 'top', horizontal: 'left' }}
                slotProps={{
                  paper: {
                    sx: {
                      mt: -0.5,
                      minWidth: { xs: 260, sm: 300 },
                      maxWidth: 'calc(100vw - 24px)',
                      borderRadius: 3,
                      boxShadow: '0 10px 32px rgba(20, 42, 48, 0.16)',
                      overflow: 'hidden',
                    },
                  },
                  list: { 'aria-labelledby': 'account-menu-button', sx: { p: 0, textAlign: 'right' } },
                }}
              >
                <Box sx={{ px: 2.25, py: 2 }}>
                  <Typography variant="subtitle1" noWrap sx={{ fontWeight: 700 }}>
                    {accountLabel}
                  </Typography>
                  {currentUser?.username && (
                    <Typography variant="body2" color="text.secondary" noWrap>
                      שם משתמש: {currentUser.username}
                    </Typography>
                  )}
                  {accountRoleLabel && displayName && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                      {accountRoleLabel}
                    </Typography>
                  )}
                </Box>
                <Divider />
                {(accountRole === Role.Participant || accountRole === Role.Staff) && (
                  <MenuItem
                    component={RouterLink}
                    to="/my-profile"
                    onClick={handleAccountMenuClose}
                    sx={{ minHeight: 48, gap: 1, '&:hover': { bgcolor: 'action.hover' } }}
                  >
                    <ListItemIcon sx={{ minWidth: 32, color: 'primary.main' }}><PersonIcon fontSize="small" /></ListItemIcon>
                    פרופיל שלי
                  </MenuItem>
                )}
                {(accountRole === Role.Participant || accountRole === Role.Staff) && <Divider />}
                <MenuItem
                  component={RouterLink}
                  to="/change-password"
                  onClick={handleAccountMenuClose}
                  sx={{ minHeight: 48, gap: 1, '&:hover': { bgcolor: 'action.hover' } }}
                >
                  <ListItemIcon sx={{ minWidth: 32, color: 'primary.main' }}><LockResetIcon fontSize="small" /></ListItemIcon>
                  שינוי סיסמה
                </MenuItem>
                <Divider />
                <MenuItem onClick={handleLogout} sx={{ minHeight: 48, gap: 1, '&:hover': { bgcolor: 'action.hover' } }}>
                  <ListItemIcon sx={{ minWidth: 32, color: 'error.main' }}><LogoutIcon fontSize="small" /></ListItemIcon>
                  התנתקות
                </MenuItem>
              </Menu>
            </>
          )}
        </Toolbar>
      </AppBar>
      <Drawer
        variant="persistent"
        // The RTL Emotion cache flips MUI's physical "left" anchor to the visual right.
        anchor="left"
        open={open}
        sx={{
          width: open ? drawerWidth : 0,
          flexShrink: 0,
          '& .MuiDrawer-paper': {
            width: drawerWidth,
            boxSizing: 'border-box',
            borderInlineEnd: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
          },
        }}
      >
        <Toolbar sx={{ minHeight: 'clamp(56px, 8vh, 72px)' }} />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, py: 2 }}>
          <Avatar sx={{ bgcolor: 'primary.main', width: 36, height: 36, fontWeight: 700 }}>
            {claims?.role?.[0] ?? '?'}
          </Avatar>
          <Box sx={{ overflow: 'hidden' }}>
            {claims && roleLabel[claims.role] && (
              <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                {roleLabel[claims.role]}
              </Typography>
            )}
            <Typography variant="caption" color="text.secondary" noWrap>
              מחוברת למערכת
            </Typography>
          </Box>
        </Box>
        <Divider />
        {visibleSections.map((section) => (
          <List
            key={section.title}
            subheader={
              <ListSubheader
                component="div"
                sx={{ bgcolor: 'transparent', lineHeight: '32px', fontWeight: 600 }}
              >
                {section.title}
              </ListSubheader>
            }
          >
            {section.items.map((item) => {
              const active = location.pathname === item.path;
              return (
                <ListItemButton
                  key={item.path}
                  component={RouterLink}
                  to={item.path}
                  selected={active}
                  sx={{
                    mx: 1,
                    borderRadius: 2,
                    mb: 0.5,
                    '&.Mui-selected': {
                      bgcolor: 'primary.main',
                      color: 'primary.contrastText',
                      '& .MuiListItemIcon-root': { color: 'primary.contrastText' },
                      '&:hover': { bgcolor: 'primary.dark' },
                    },
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 40 }}>{item.icon}</ListItemIcon>
                  <ListItemText primary={item.label} />
                </ListItemButton>
              );
            })}
          </List>
        ))}
      </Drawer>
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 'clamp(12px, 1.5vw, 24px)',
          minWidth: 0,
          // Logical start is the right edge in this RTL document, matching the drawer.
          marginInlineStart: open ? `${drawerWidth}px` : 0,
          transition: (t) => t.transitions.create('margin', { duration: t.transitions.duration.short }),
        }}
      >
        <Toolbar />
        <Outlet />
      </Box>
    </Box>
  );
}
