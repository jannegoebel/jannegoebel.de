# Mailversand über Microsoft Graph

Das Postfach `info@jannegoebel.de` liegt in Microsoft 365. Die App versendet in Produktion über Graph `sendMail` mit App-only-Auth (Entra-App mit `Mail.Send`). Die Berechtigung ist per RBAC for Applications auf dieses eine Postfach beschränkt. Microsoft schaltet Basic Auth für SMTP AUTH ab, ein klassischer SMTP-Login ist deshalb keine Dauerlösung. Ein externer Relay (z. B. Brevo) wäre ein weiterer Anbieter mit eigenem DKIM, obwohl M365 bereits bezahlt ist.

Entwicklung, Tests und E2E nutzen SMTP gegen Mailpit über dieselbe `MailTransport`-Abstraktion. Ein Alert kommt 30 Tage vor Ablauf des Secrets.

DNS: DKIM aktivieren, DMARC einrichten, SPF ohne IONOS.
