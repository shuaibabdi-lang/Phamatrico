Mada Tech Solutions front-end (split build)

index.html        page markup (same as before)
css/app.css       all styles, in the same order as the single-file version
js/app.js         main application: users, inventory, sales, customers, suppliers, quotations, reports
js/documents.js   invoice, quotation and credit note layouts, preview, print and PDF
js/company.js     company profile and logo settings
js/verify-statements.js   posting verification, delete confirmation, credit control, statements
favicon.svg, favicon.png   the NC tab icon (aqua background)

Keep the folder structure together. Open index.html in Chrome or Edge.
MED-AFRO SUPPLIES LIMITED keeps its data in this browser (localStorage), as before.

Companies (customers of Mada Workspace) sign in with the Mada Tech login created for them. Each company gets its own empty workspace on the server (DATA_DIR) and cannot see any other company's data.

server.py serves the app and the company workspaces (Python standard library only).
Environment:
  DATA_DIR      where the database is kept (on Railway, the mounted volume, e.g. /data)
  INTERNAL_KEY  shared secret used by Mada Workspace to create, suspend, reset and delete company logins
  PORT, HOST    optional (default 8080, 0.0.0.0)
Run locally: python3 server.py
The sign-in screen only signs in; there is no public sign-up. The site Administrator account is built in. Administrators add other users under Admin Mgr, Users & Roles.

Expenses start as Unposted. Post asks for a username and password; a posted expense cannot be changed or deleted.
Admin Mgr > Clear Posted Records removes every posted document and posted stock journal line, to start fresh. Items, suppliers, customers, company details and users are kept, drafts are not affected, and a backup file downloads first. It asks for your own password; the screen is open to the Administrator role by default.
For a customer who is not registered (Registered box unticked on customer setup), invoices, customer statements and
quotations leave out company details, the logo and payment details. Registered customers keep them.

Average cost is stored per unit, as before, so stock, cost of sales and minimum prices are unchanged. The Stock Manager list, its Excel/CSV export and the item form show the average per pack (per unit x pack size). Supplier bonus packs are counted in the average: cost = packs x price less discount, divided by units received including bonus.
