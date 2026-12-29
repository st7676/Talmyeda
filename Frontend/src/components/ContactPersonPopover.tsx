import { useState } from 'react';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import Popover from '@mui/material/Popover';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import type { ContactPerson } from '../types';

/** The contact's name; clicking it opens a floating card with the details. */
export function ContactPersonPopover({ contact }: { contact?: ContactPerson | null }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  if (!contact?.name) return '—';

  const details = [
    { label: 'תפקיד', value: contact.role },
    { label: 'טלפון', value: contact.phone, href: `tel:${contact.phone}` },
    { label: 'דוא"ל', value: contact.email, href: `mailto:${contact.email}` },
  ].filter((detail) => detail.value);

  return (
    <>
      <Link component="button" type="button" onClick={(event) => setAnchor(event.currentTarget)}>
        {contact.name}
      </Link>
      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Box dir="rtl" sx={{ p: 2, minWidth: 240 }}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 2,
              mb: 1,
            }}
          >
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              {contact.name}
            </Typography>
            <IconButton size="small" aria-label="סגירה" onClick={() => setAnchor(null)}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>
          <Stack spacing={0.5}>
            {details.map((detail) => (
              <Typography key={detail.label} variant="body2">
                {detail.label}:{' '}
                {detail.href ? (
                  <Link href={detail.href} dir="ltr">
                    {detail.value}
                  </Link>
                ) : (
                  detail.value
                )}
              </Typography>
            ))}
            {details.length === 0 && (
              <Typography variant="body2" color="text.secondary">
                לא הוזנו פרטים נוספים
              </Typography>
            )}
          </Stack>
        </Box>
      </Popover>
    </>
  );
}
