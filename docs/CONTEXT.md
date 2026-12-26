# Personal v2.1

Persönliche Website von Janne Göbel mit Lebenslauf, Projekten, Jannegram, Song of the Day und weiteren Inhalten, plus einem privaten Dashboard zu ihrer Pflege.

Code, Collections, Routen und Übersetzungs-Keys verwenden die englischen Bezeichner in Klammern.

## Sprache

### Zugang

**Nutzer** (`user`):
Der einzige Account der App: Janne. Er wird beim First-Setup angelegt.
_Vermeiden_: Admin-Rolle, Mitglied, Invite

**Verknüpfter Provider** (`linked provider`):
Google oder Apple, nachträglich mit dem Nutzer verbunden und danach als Login nutzbar.
_Vermeiden_: Social Sign-up

### Inhalte

**Modul** (`module`):
Ein Feature mit eigener Logik im Code, z. B. Lebenslauf, Jannegram oder Song of the Day.
_Vermeiden_: Plugin, Feature-Flag

**Modul-Tab** (`module tab`):
Ein Modul, das als Eintrag in der Navigation erscheint.

**Collection** (`collection`):
Ein im Dashboard definierter Navigationseintrag mit frei editierbaren Pages; entweder **Singleton** oder **Multiton**.
_Vermeiden_: Kollektion, Sammlung, Content-Type

**Singleton** (`singleton`):
Eine Collection mit genau einer Page, die der Tab direkt öffnet.

**Multiton** (`multiton`):
Eine Collection mit einer **Übersicht** und beliebig vielen **Unterseiten**.

**Übersicht** (`overview`):
Die Seite einer Multiton-Collection mit fester Struktur: Intro mit **Beschreibung** und die Liste der Unterseiten.
_Vermeiden_: Index-Page, Listing

**Page** (`page`):
Eine frei bearbeitbare Seite aus Metadaten und Blocks; die Page eines Singletons oder eine Unterseite eines Multitons.
_Vermeiden_: Entry, Beitrag, Post

**Unterseite** (`subpage`):
Eine Page einer Multiton-Collection.

**Eigenschaft** (`property`):
Ein typisiertes Zusatzfeld, das eine Multiton-Collection für ihre Unterseiten definiert, z. B. der Projektstatus.
_Vermeiden_: Custom Field, Attribut

**Block** (`block`):
Ein Baustein einer Page. Der Typ ist im Code definiert, Anordnung und Inhalt in Daten.
_Vermeiden_: Komponente, Widget, Baustein (in Code und Docs)

**Vorlage** (`template`):
Ein Block-Layout, mit dem eine neue Unterseite startet; danach ist die Unterseite unabhängig.
_Vermeiden_: Layout, Theme

**Entwurf** (`draft`):
Der bearbeitete, automatisch gespeicherte Stand einer Page.

**Veröffentlichter Stand** (`published`):
Der Stand einer Page, den die Website zeigt.

**Version** (`version`):
Ein unveränderlicher Snapshot, der bei jeder Veröffentlichung entsteht.
_Vermeiden_: Revision, Backup

**Rechtstext** (`legal page`):
Impressum (`imprint`) oder Datenschutz (`privacy`); versioniert mit **Stand-Datum** (`effective date`).

**Localized\<T\>**:
Ein Wert in allen Sprachen: `{ de: T, en: T }`.
_Vermeiden_: TranslatedString, `german`/`english`

### Medien und Integrationen

**Upload** (`upload`):
Eine hochgeladene Datei mit Varianten. Sie ist `attached`, solange etwas sie verwendet, sonst `released`.
_Vermeiden_: Asset, Datei

**Connector** (`connector`):
Eine konfigurierte Integration mit einem externen Dienst, hier Spotify. Die Secrets sind verschlüsselt.
_Vermeiden_: Middleware

**Location** (`location`):
Ein Snapshot aus der Photon-Ortssuche: `{ label, street, postcode, city, countryCode, coordinates, providerId }`. Nur `label` und `coordinates` sind immer da.

**Landmark** (`landmark`):
Ein Ort in Jannegram: Name, **Location**, Bilder, optional Datum und Tags.
_Vermeiden_: Pin, Spot

**Kontaktmethode** (`contact method`):
Ein Eintrag der Kontaktseite mit Typ, URL und Icon-Verweis.

**Station** (`resume entry`):
Ein Eintrag im Lebenslauf: Ausbildung, Beruf oder Hobby mit Zeitraum.

**Song** (`song`):
Der Song of the Day eines Tages in Berliner Zeit: Datum und Track-ID bei Spotify.

### Quiz

**Quizfrage** (`quiz question`):
Eine Frage mit vier Antworten, entweder normal (`normal`, genau eine richtige) oder obligatorisch (`obligatory`, alle richtig).

**Runde** (`round`):
Ein Spiel mit 15 Quizfragen.
_Vermeiden_: Session, Match

**Joker** (`lifeline`):
Eine Hilfe, die einmal pro Runde einsetzbar ist: 50:50, Publikum, Telefon, Experte.

## Beziehungen

- Eine **Collection** ist entweder **Singleton** (genau eine **Page**) oder **Multiton** (eine **Übersicht** und null bis viele **Unterseiten**)
- Eine **Multiton**-Collection definiert null bis viele **Eigenschaften** und **Vorlagen**
- Eine **Page** hat einen **Entwurf**, höchstens einen **veröffentlichten Stand** und bis zu 20 **Versionen**
- Ein **Block** gehört zu genau einer **Page** oder **Vorlage**; der Block **Spalten** enthält Blocks, aber nur eine Ebene tief
- Ein **Rechtstext** hat eine oder mehrere **Versionen**
