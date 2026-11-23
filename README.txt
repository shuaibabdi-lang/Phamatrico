NovaCore front-end (split build)

index.html        page markup (same as before)
css/app.css       all styles, in the same order as the single-file version
js/app.js         main application: users, inventory, sales, customers, suppliers, quotations, reports
js/documents.js   invoice, quotation and credit note layouts, preview, print and PDF
js/company.js     company profile and logo settings
js/verify-statements.js   posting verification, delete confirmation, credit control, statements
favicon.svg, favicon.png   the NC tab icon (aqua background)

Keep the folder structure together. Open index.html in Chrome or Edge.
Data is still stored in the browser (localStorage); there is no server yet.
The sign-in screen only signs in; there is no public sign-up. The site Administrator account is built in. Administrators add other users under Admin Mgr, Users & Roles.

Expenses start as Unposted. Post asks for a username and password; a posted expense cannot be changed or deleted.
For a customer who is not registered (Registered box unticked on customer setup), invoices, customer statements and
quotations leave out company details, the logo and payment details. Registered customers keep them.

Average cost is stored per unit, as before, so stock, cost of sales and minimum prices are unchanged. The Stock Manager list, its Excel/CSV export and the item form show the average per pack (per unit x pack size). Supplier bonus packs are counted in the average: cost = packs x price less discount, divided by units received including bonus.
