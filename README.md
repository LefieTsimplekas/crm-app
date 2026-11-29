# Leads CRM

Εσωτερικό CRM για εταιρείες, επαφές, leads και ενέργειες εκθέσεων. Η κύρια εφαρμογή είναι σε React και TypeScript, δημοσιεύεται στο GitHub Pages και χρησιμοποιεί Supabase για PostgreSQL, σύνδεση χρηστών, αποθήκευση PDF και Edge Functions.

## Εκδόσεις

| Διαδρομή στο GitHub Pages | Τι ανοίγει |
| --- | --- |
| `/crm-app/` | Κύρια εφαρμογή React |
| `/crm-app/legacy/` | Εφεδρική εφαρμογή HTML με την ίδια βάση Supabase |
| `/crm-app/next/` | Ανακατεύθυνση παλιών συνδέσμων προς την κύρια εφαρμογή, με διατήρηση παραμέτρων και hash |

## Λειτουργίες

- **Παρακολούθηση και εταιρείες.** Φίλτρα ανά χρονιά, χειριστή και στήλη, επιλογή στηλών και καρτέλα με στοιχεία εταιρείας, επαφές, leads ανά χρονιά, ιστορικό και προσφορές.
- **Σύνοψη και αναφορά.** Σύγκριση χρονιών, δείκτες και προσαρμοσμένες μετρήσεις. Ο πίνακας «Προέλευση × Πορεία ενδιαφέροντος» υποστηρίζει αλλαγή σειράς και απόκρυψη στηλών. Τα σύνολά του αφορούν τις ορατές στήλες. Με επιλογή μίας ή περισσότερων προελεύσεων, η αναφορά εμφανίζει τις αντίστοιχες εταιρείες με τα email των επαφών τους.
- **PDF και email.** Εκτύπωση, λήψη ή κοινοποίηση της αναφοράς με τις επιλογές της οθόνης. Η απευθείας αποστολή από το CRM υποστηρίζει Resend και προαιρετικά Gmail για έναν συγκεκριμένο λογαριασμό CRM, μετά τη ρύθμιση του Supabase.
- **Κατόψεις.** Προβολή συγχρονισμένων PDF από OneDrive μέσω ιδιωτικού Supabase Storage. Οι διαχειριστές επιλέγουν ποιες κατόψεις εμφανίζονται και μπορούν να τις αρχειοθετήσουν ή να τις επαναφέρουν.
- **Εισαγωγή και εξαγωγή.** Εισαγωγή Excel ή CSV με αντιστοίχιση στηλών και έλεγχο διπλών. Εξαγωγή εταιρειών, leads, ενεργειών, επαφών και λιστών σε Excel.
- **Ρυθμίσεις.** Διαχείριση λιστών, ενοποίηση χωρών, προαιρετική πρόταση κλάδου με AI και προσωπικές προτιμήσεις. Η εφαρμογή υποστηρίζει εγκατάσταση ως PWA.

## Δομή αποθετηρίου

| Διαδρομή | Περιεχόμενο |
| --- | --- |
| [`web/`](web/) | Εφαρμογή React. Το `src/pages/` έχει τις οθόνες, το `src/components/` τις φόρμες και τους πίνακες, το `src/domain/` τους κανόνες και τα tests και το `src/data/` τη σύνδεση με το Supabase. |
| [`db/`](db/) | Αρχικό σχήμα και SQL για τις λειτουργίες του CRM. |
| [`supabase/functions/`](supabase/functions/) | Οι Edge Functions `send-report`, `sync-floor-plan` και `suggest-sector`. |
| [`scripts/Sync-FloorPlan.ps1`](scripts/Sync-FloorPlan.ps1) | Συγχρονισμός PDF από τον φάκελο OneDrive σε Windows. |
| [`index.html`](index.html), [`manifest.webmanifest`](manifest.webmanifest), [`sw.js`](sw.js) | Εφεδρική εφαρμογή HTML και τα αρχεία εγκατάστασής της. |
| [`icons/`](icons/), [`img/`](img/) | Κοινά εικονίδια και λογότυπο προσφορών. Το [`icons/icon-192.png`](icons/icon-192.png) εμφανίζεται στην καρτέλα του browser. |
| [`.github/`](.github/) | Έλεγχοι, δημοσίευση στο GitHub Pages και ανακατεύθυνση από `/next/`. |

## Τοπική ανάπτυξη

Το GitHub Actions χρησιμοποιεί Node.js 22. Το UI χρησιμοποιεί Mantine και CSS Modules, με κοινές ρυθμίσεις εμφάνισης στο [`web/src/theme.ts`](web/src/theme.ts). Οι κανόνες του React βρίσκονται στο [`web/AGENTS.md`](web/AGENTS.md).

```bash
cd web
npm ci
npm run dev
```

Άνοιξε τη διαδρομή που εμφανίζει το Vite. Με τις προεπιλεγμένες ρυθμίσεις είναι το `http://localhost:5173/crm-app/`. Για σύνδεση με δοκιμαστικό Supabase project όρισε `VITE_SUPABASE_URL` και `VITE_SUPABASE_KEY` με το αντίστοιχο δημόσιο publishable κλειδί.

Πριν από δημοσίευση, τρέξε τους ελέγχους μέσα στο `web/`.

```bash
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
```

## Δημοσίευση και Supabase

Η [ροή GitHub Pages](.github/workflows/pages.yml) τρέχει σε κάθε push στο `main`. Χτίζει τη React και χρησιμοποιεί το [`assemble-pages.sh`](.github/scripts/assemble-pages.sh) για να συγκεντρώσει την κύρια εφαρμογή, το `/legacy/`, το `/next/` και τα κοινά εικονίδια. Στο GitHub, η ρύθμιση βρίσκεται στο **Settings → Pages → Source → GitHub Actions**.

Για νέο Supabase project, ξεκίνα από το [`db/schema.sql`](db/schema.sql) και εφάρμοσε τα επιμέρους SQL των λειτουργιών που θα χρησιμοποιήσεις. Στο υπάρχον project εφαρμόζονται οι αντίστοιχες αλλαγές SQL. Οι λογαριασμοί της ομάδας δημιουργούνται από **Supabase → Authentication → Users**. Η πρόσβαση στη βάση και στις κατόψεις ελέγχεται με πολιτικές Row Level Security. Τα ιδιωτικά κλειδιά των συνδέσεων μένουν στα **Supabase Edge Function Secrets**.

Η δημοσίευση στο GitHub Pages ενημερώνει την εφαρμογή στον browser. Οι αλλαγές SQL και η ανάπτυξη των Edge Functions γίνονται στο Supabase.

- [Αρχική ρύθμιση συγχρονισμού κατόψεων](docs/floor-plan-sync.md)
- [Κατάλογος και διαχείριση κατόψεων](docs/floor-plan-catalog.md)
- [Αποστολή αναφοράς μέσω Resend ή Gmail](docs/report-email.md)
