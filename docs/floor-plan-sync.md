# Συγχρονισμός της κάτοψης Hall 13

Το OneDrive είναι η πηγή του αρχείου. Το Supabase κρατά ένα ιδιωτικό αντίγραφο για τους εγκεκριμένους λογαριασμούς CRM. Η πρόσβαση στη μία υπηρεσία διαχειρίζεται ξεχωριστά από την πρόσβαση στην άλλη.

## 1. Πηγή

Βεβαιώσου ότι ο κάτοχος του φακέλου εγκρίνει τη διάθεση της κάτοψης στους συγκεκριμένους χρήστες του CRM. Πρόσθεσε τη συντόμευση του κοινόχρηστου φακέλου στο εταιρικό OneDrive στα Windows. Άνοιξε το PDF από την Εξερεύνηση και κράτησε την τοπική διαδρομή του. Για χαμηλότερη πιθανότητα διακοπής όταν συγχρονίζεται το αρχείο, επίλεξε «Να διατηρείται πάντα σε αυτήν τη συσκευή».

## 2. Supabase

1. Εκτέλεσε το `db/floor_plan_storage.sql` στον SQL Editor του συγκεκριμένου project.
2. Δημιούργησε ένα τυχαίο κλειδί 64 χαρακτήρων και πρόσθεσέ το ως Edge Function secret με όνομα `FLOOR_PLAN_SYNC_KEY`.
3. Από το αποθετήριο, δημοσίευσε τη function. Η function ελέγχει η ίδια το κλειδί του script, ενώ το gateway δεν απαιτεί JWT για αυτό το endpoint.

   ```sh
   supabase functions deploy sync-floor-plan --project-ref PROJECT_REF --no-verify-jwt
   ```

4. Για κάθε εγκεκριμένο λογαριασμό που υπάρχει ήδη στο CRM, καταχώρισε το email του στο παρακάτω SQL και εκτέλεσέ το.

   ```sql
   insert into public.floor_plan_viewers (user_id)
   select id from auth.users where lower(email) = lower('approved-user@example.com')
   on conflict do nothing;
   ```

   Για ανάκληση, αφαίρεσε το αντίστοιχο `user_id` από το `public.floor_plan_viewers`. Αφαίρεση από τον φάκελο OneDrive δεν ενημερώνει αυτή τη λίστα. Η ανάκληση σταματά τις νέες λήψεις.

## 3. Windows

Αποθήκευσε το script στον υπολογιστή που συγχρονίζει το OneDrive. Εκτέλεσε τις εντολές από PowerShell ως ο ίδιος χρήστης. Αντικατάστησε τις ενδεικτικές διαδρομές και το `PROJECT_REF`. Κράτησε το αρχείο κλειδιού εκτός OneDrive και αποθετηρίου. Στο πρώτο βήμα, η προτροπή παίρνει το ίδιο κλειδί που έβαλες στο Supabase και το αποθηκεύει κρυπτογραφημένο για τον τρέχοντα χρήστη Windows.

```powershell
.\Sync-FloorPlan.ps1 -SourcePdf 'C:\OneDrive\Κατόψεις\Hall 13.pdf' -ProjectRef 'PROJECT_REF' -KeyFile "$env:LOCALAPPDATA\crm-floor-plan-key.xml" -ConfigureKey
.\Sync-FloorPlan.ps1 -SourcePdf 'C:\OneDrive\Κατόψεις\Hall 13.pdf' -ProjectRef 'PROJECT_REF' -KeyFile "$env:LOCALAPPDATA\crm-floor-plan-key.xml"
```

Μόλις πετύχει η πρώτη εκτέλεση, άνοιξε «Κατόψεις» από έναν εγκεκριμένο λογαριασμό και έλεγξε με δεύτερο λογαριασμό χωρίς δικαίωμα ότι η προβολή δεν ανοίγει. Ρύθμισε Windows Task Scheduler να εκτελεί τη δεύτερη εντολή ανά 5 λεπτά ως ο ίδιος χρήστης, με μία μόνο ενεργή εκτέλεση τη φορά. Ο υπολογιστής και το OneDrive χρειάζεται να λειτουργούν για να περνούν οι αλλαγές. Το script ξαναστέλνει μόνο όταν αλλάξουν τα bytes του PDF. Αν διαγραφεί το αντικείμενο από το Storage, διαγράφεις και το τοπικό αρχείο κατάστασης `.sha256` για να ξαναγίνει μεταφορά.
