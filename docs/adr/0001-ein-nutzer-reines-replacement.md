# Ein Nutzer, reines Replacement

Personal v2.1 ersetzt personal-v2 für genau einen Nutzer (Janne). Es gibt keine Mandanten, keine Rollen und keine Invites. Das First-Setup legt den Nutzer an, danach ist die Registrierung dauerhaft geschlossen. Ein Rollen- oder Einladungssystem würde Auth, Zugriffsprüfungen und Tests aufblähen, ohne dass es gebraucht wird. Falls später weitere Nutzer dazukommen (z. B. mit der Date-App in v2.2.0), entsteht ein Nutzerverwaltungs-Modul mit eigener ADR. Die API ist dafür versioniert; Bearer-Tokens kommen mit der ersten nativen App dazu.
