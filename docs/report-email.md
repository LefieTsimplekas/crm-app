# Αποστολή αναφοράς με email

Η επιλογή «Αποστολή αναφοράς με email» βρίσκεται στην καρτέλα «Αναφορά». Η φόρμα επισυνάπτει PDF με τα φίλτρα και τις μετρήσεις που βλέπει ο χρήστης κατά το άνοιγμά της. Ο χρήστης ελέγχει τον παραλήπτη, το θέμα και το μήνυμα πριν από την αποστολή.

## Ενεργοποίηση

1. Στο Resend, επαλήθευσε με το IT το domain αποστολής. Δημιούργησε API key με δικαίωμα αποστολής για αυτό το domain.
2. Στο Supabase SQL Editor εκτέλεσε το `db/report_email.sql`. Η migration ορίζει όριο 10 προσπαθειών ανά χρήστη ανά ώρα UTC.
3. Στο Supabase → Edge Functions → Secrets όρισε τα εξής.

   | Όνομα | Τιμή |
   | --- | --- |
   | `RESEND_API_KEY` | Το κλειδί αποστολής από το Resend |
   | `REPORT_EMAIL_FROM` | Κοινός αποστολέας στο επαληθευμένο domain, π.χ. `FGEnergy CRM <reports@example.org>` |
   | `REPORT_EMAIL_USER_DOMAIN` | Το domain των επιβεβαιωμένων εταιρικών λογαριασμών CRM, π.χ. `helexpo.gr` |

4. Ανέπτυξε τη συνάρτηση. Η συνάρτηση ελέγχει η ίδια το Supabase access token μέσω Auth πριν αποδεχτεί αποστολή.

   ```sh
   supabase functions deploy send-report --project-ref PROJECT_REF --no-verify-jwt
   ```

5. Δημοσίευσε το React και κάνε μία δοκιμή σε δική σου διεύθυνση. Επιβεβαίωσε ότι ανοίγει το PDF και ότι η απάντηση κατευθύνεται στο email του λογαριασμού CRM.

Το `Reply-To` λαμβάνεται από το επιβεβαιωμένο email του συνδεδεμένου χρήστη. Η αναφορά (έως 5 MB) και το μήνυμα περνούν από το Resend για την αποστολή. Η ένδειξη επιτυχίας δηλώνει αποδοχή από την υπηρεσία email. Η τελική παράδοση ελέγχεται από τον παραλήπτη ή από το Resend.

Για αρχική δοκιμή χωρίς αλλαγές DNS, μπορείς να βάλεις προσωρινά `REPORT_EMAIL_FROM=FGEnergy CRM <onboarding@resend.dev>`. Με αυτόν τον αποστολέα, η δοκιμή μπορεί να σταλεί μόνο στη διεύθυνση με την οποία δημιουργήθηκε ο λογαριασμός Resend. Για δοκιμή χρησιμοποίησε αναφορά με δοκιμαστικά δεδομένα.

## Αποστολή από προσωπικό Gmail

Το Gmail είναι προαιρετικό για έναν επιβεβαιωμένο λογαριασμό CRM. Για τους υπόλοιπους χρήστες η αποστολή συνεχίζει μέσω Resend. Το εταιρικό email του χρήστη παραμένει στο πεδίο `Reply-To`.

1. Στο Google Cloud δημιούργησε project, ενεργοποίησε το **Gmail API** και ρύθμισε το Google Auth Platform. Για δοκιμή όρισε **External → Testing** και πρόσθεσε τη διεύθυνση Gmail ως test user.
2. Δημιούργησε OAuth client τύπου **Web application**. Στα **Authorized redirect URIs** πρόσθεσε ακριβώς `https://developers.google.com/oauthplayground`.
3. Στο [OAuth 2.0 Playground](https://developers.google.com/oauthplayground/) άνοιξε τις ρυθμίσεις, επίλεξε **Use your own OAuth credentials** και βάλε το client ID και το client secret. Στο πρώτο βήμα βάλε μόνο το scope `https://www.googleapis.com/auth/gmail.send`, πάτα **Authorize APIs** και επίλεξε το Gmail που θα στέλνει. Στο δεύτερο πάτα **Exchange authorization code for tokens**. Χρειάζεσαι το **refresh token**.
4. Εκτέλεσε το `db/report_email_gmail.sql` στο Supabase και ανέπτυξε το ενημερωμένο `send-report` με τις ίδιες ρυθμίσεις JWT. Η migration χρειάζεται το ήδη εγκατεστημένο `db/report_email.sql` για το όριο αποστολών.
5. Πρόσθεσε τα παρακάτω στα Supabase Edge Function Secrets. Το `GMAIL_REPORT_OWNER` ενεργοποιεί τη δρομολόγηση προς Gmail, οπότε πρόσθεσέ το τελευταίο.

   | Όνομα | Τιμή |
   | --- | --- |
   | `GMAIL_REPORT_FROM` | Η διεύθυνση Gmail που έδωσε την άδεια |
   | `GMAIL_OAUTH_CLIENT_ID` | Το Google OAuth client ID |
   | `GMAIL_OAUTH_CLIENT_SECRET` | Το Google OAuth client secret |
   | `GMAIL_OAUTH_REFRESH_TOKEN` | Το refresh token |
   | `GMAIL_REPORT_OWNER` | Η επιβεβαιωμένη εταιρική διεύθυνση με την οποία συνδέεσαι στο CRM |

6. Από τον λογαριασμό CRM που όρισες στο `GMAIL_REPORT_OWNER`, στείλε μια δοκιμαστική αναφορά με δοκιμαστικά δεδομένα. Έλεγξε τη λήψη και τα **Απεσταλμένα** στο Gmail.

Στη δοκιμαστική λειτουργία **External → Testing**, το refresh token για το Gmail λήγει σε επτά ημέρες. Για σταθερή χρήση, ρύθμισε την κατάσταση δημοσίευσης και την τυχόν επαλήθευση της εφαρμογής στο Google Auth Platform πριν εκδώσεις νέο refresh token.

### Αν η σύνδεση με το Gmail αποτυγχάνει

- Αν χρειάζεται νέα εξουσιοδότηση, επανάλαβε το βήμα 3 με το ίδιο Gmail αποστολής και τα στοιχεία του ίδιου OAuth client. Αντικατάστησε μόνο το `GMAIL_OAUTH_REFRESH_TOKEN` στο **Supabase → Edge Functions → Secrets**.
- Αν το Gmail απορρίπτει τις ρυθμίσεις OAuth, έλεγξε ότι `GMAIL_OAUTH_CLIENT_ID` και `GMAIL_OAUTH_CLIENT_SECRET` ανήκουν στον client που εξέδωσε το refresh token.
- Το γενικό μήνυμα από παλαιότερη έκδοση μπορεί επίσης να δηλώνει προσωρινή αποτυχία επικοινωνίας με το σημείο ανανέωσης του Google OAuth. Η ανάλυση των νέων μηνυμάτων απαιτεί δημοσίευση της ενημερωμένης `send-report` και του React.
