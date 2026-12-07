# Εβδομαδιαία ενημέρωση FGEnergy CRM με email

Κάθε Δευτέρα στις 09:00 ώρα Ελλάδας αποστέλλεται σε έναν παραλήπτη η σύνοψη για τη χρονιά που έχει οριστεί. Το email περιλαμβάνει νέα leads και νέους επιβεβαιωμένους εκθέτες από την προηγούμενη Δευτέρα έως την Κυριακή, τις κρατήσεις που λήγουν τη νέα εβδομάδα και τη συνολική οικονομική εικόνα ανά περίπτερο.

Οι νέες επιβεβαιώσεις μετρώνται όταν το lead έχει ακόμη την πορεία του επιβεβαιωμένου εκθέτη. Η ημερομηνία επιβεβαίωσης αρχίζει να καταγράφεται με την εγκατάσταση του SQL. Οι παλιότεροι επιβεβαιωμένοι εκθέτες περιλαμβάνονται στην οικονομική εικόνα.

## Ενεργοποίηση

1. Στο Supabase SQL Editor έλεγξε ότι υπάρχουν η στήλη `public.leads.agreed_amount` και ο πίνακας `public.stand_bookings`. Αν λείπουν, εκτέλεσε με αυτή τη σειρά τα `db/create_lead_bundle.sql` και `db/stand_bookings.sql` για όσα λείπουν. Έπειτα εκτέλεσε το `db/weekly_crm_email.sql`.
2. Στο Supabase → Edge Functions → Secrets επιβεβαίωσε τα `RESEND_API_KEY` και `REPORT_EMAIL_FROM` με αποστολέα στο επαληθευμένο domain. Πρόσθεσε τα εξής.

   | Όνομα | Τιμή |
   | --- | --- |
   | `WEEKLY_CRM_EMAIL_TO` | Η μία διεύθυνση παραλήπτη |
   | `WEEKLY_CRM_EMAIL_YEAR` | `2027` |
   | `WEEKLY_CRM_CRON_SECRET` | Ξεχωριστό τυχαίο μυστικό, π.χ. από `openssl rand -hex 32` |

3. Ανέπτυξε την Edge Function. Η συνάρτηση ελέγχει το ξεχωριστό μυστικό του προγραμματισμού πριν προσπελάσει τη βάση ή το Resend.

   ```sh
   supabase functions deploy send-weekly-summary --project-ref PROJECT_REF --no-verify-jwt
   ```

4. Στο Vault δημιούργησε τα `weekly_crm_email_project_url` (το URL του ίδιου Supabase project) και `weekly_crm_email_cron_secret` (ίδια τιμή με το `WEEKLY_CRM_CRON_SECRET`). Ενεργοποίησε Supabase Cron (`pg_cron`) και `pg_net`, αν λείπουν. Εκτέλεσε τελευταίο το `db/weekly_crm_email_schedule.sql`.
5. Κάνε την πρώτη δοκιμή σε δοκιμαστικό Supabase με φανταστικά leads και δικό σου email. Έλεγξε τα Edge Function logs, το `accepted_at` στον πίνακα `weekly_crm_email_runs` και την παραλαβή. Το `accepted_at` δηλώνει αποδοχή από το Resend. Η παραλαβή επιβεβαιώνεται στο γραμματοκιβώτιο ή στο Resend.

Η εργασία καλεί τη συνάρτηση σε υποψήφιες ώρες UTC για χειμώνα και καλοκαίρι. Η βάση χρησιμοποιεί τη ζώνη `Europe/Athens` και προετοιμάζει την αναφορά στο παράθυρο 09:00–09:59 της Δευτέρας. Σε προσωρινή αποτυχία η εργασία ξαναδοκιμάζει ανά 15 λεπτά μέσα σε αυτό το παράθυρο. Η εβδομαδιαία εγγραφή και το κλειδί του Resend αποτρέπουν διπλές αποστολές σε επανάληψη.

Για παύση της αποστολής, εκτέλεσε `select cron.unschedule('weekly-crm-email');` στο SQL Editor. Για επανενεργοποίηση, εκτέλεσε ξανά το `db/weekly_crm_email_schedule.sql`.
