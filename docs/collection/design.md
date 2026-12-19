# Brick Catalog — Collection Foundation (v0.1, ontwerp)

## Integratie
Gecontroleerde hoofdbranch: brickninja-org/brick-catalog.eu, main.
De repository heeft Prisma 7.8.0, PostgreSQL, prisma.config.ts met schema: './prisma/',
en models/language.prisma (Language) en models/worker.prisma (Job).
Er staan geen bestaande Prisma User/Set/Element/Minifigure-modellen in die branch.
Dit voorstel voegt daarom CollectionOwner (auth-brug) en CatalogCollectible (catalogus-brug)
toe. De gekozen authenticatieprovider is de bestaande BrickNinja-accountomgeving (bn2.me); geen bestaande modellen worden vervangen.
Bij introductie van de echte catalogus: hergebruik de canonical keys en voeg echte FK's
naar de definitieve modellen toe; maak geen tweede onafhankelijke catalogus.
CatalogCollectibleReference bewaart bron-ID's (bijvoorbeeld BrickEconomy of Rebrickable).
Elementidentiteit hoort kleur mee te nemen, design alleen is onvoldoende.

Bestanden:
- packages/database/prisma/models/collection.prisma: voorgestelde nieuwe modellen.
- docs/collection-checks.sql: aanvullende PostgreSQL CHECK-constraints.
- README.md: uitvoering en acceptatiecriteria.

Dit is het oorspronkelijke ontwerp; zie README.md voor de implementatiestatus. Er is geen uitgevoerde migratie.
Prisma CLI is niet beschikbaar in de huidige werkruimte; schema compileert hier niet aantoonbaar.
Voer in een ontwikkelbranch met de eigen afhankelijkheden uit:
```sh
cd packages/database
pnpm exec prisma format
pnpm exec prisma validate
pnpm exec prisma migrate dev --name collection_foundation --create-only
# inspecteer gegenereerde SQL; voeg docs/collection-checks.sql toe aan migration.sql
pnpm exec prisma migrate dev
pnpm run prisma:generate
```
Gebruik een aparte testdatabase; nooit migrate dev uitvoeren op productie.

## Scope / gegevensmodel
- Een eigenaar kan meerdere privécollecties beheren. Identiteit is issuer + subject.
- Gedeelde catalogus staat los van eigendom. Eén setexemplaar = één CollectionItem;
  meerdere identieke sets kunnen andere prijzen, staat, doeleinden en notities hebben.
- Onderdelen kunnen per lot worden opgeslagen, losse figuren per exemplaar.
- Eigendom, aankoop, verkoop, retour, import en documenten blijven afzonderlijk.
- Onbekend is NULL/Unknown, nooit automatisch 0, compleet of nieuw.
- Datums zonder tijd blijven datums; financiële cijfers hebben ISO-valuta.
- Notes zijn een vrije tekst, niet de bron van financiële cijfers of conditie.

## Financieel contract (geen accounting/tax module)
Bedragen incl. btw, in de valuta van de aankoop. Gebruik Decimal of integer
minor units voor berekeningen, niet JS Number. Afronding op valuta-minor-unit,
met vaste resterende-centenverdeling (largest remainder, gelijke rest: lijn-ID).

grossAmount is het LINETOTAAL voor geregistreerde kortingen. Een geïmporteerd
regelbedrag dat al netto is mag als grossAmount worden opgeslagen als de historische
korting onbekend is; voeg die korting dan nooit nogmaals toe. Bewaar context in evidence.
InvoiceTotal = som grossAmount - Discount + Shipping + Fee.
RewardRedeemed is uitsluitend een afwijkende korting die niet op de factuur
én niet als betaalmiddel is geregistreerd (bijv. extern ingewisselde bonus).
Orderkorting wordt met PurchaseAllocation op één of meer regels verdeeld.
Som allocations = adjustment.amount. Nooit dezelfde korting op lijn én order zetten.
Een gratis promotieset kan een regel met netto nul hebben; behoud eventueel bruto + korting.
Een ontvangen maar nog niet gebruikte bonus is geen aankoopkorting.

Betaling met cadeaukaart: de waarde die afgaat is payment.amount, het betaalde
economische bedrag van die kaart is economicCost. Een voor €50 gekochte kaart van
€50 is geen korting; een kaart met nominale waarde €50 en aanschafkosten €40
heeft €10 economisch voordeel. Een gratis gekregen kaart: €0 economische kosten
(volgens deze gekozen persoonlijke kostenbenadering). Bij onbekende oorsprong
blijft economicCost onbekend en blijft de definitieve netto inkoopprijs onbekend.
Gratis ontvangen credits/punten die eerder al als voordeel zijn geboekt mogen
niet nogmaals als voordeel op de nieuwe aankoop worden geboekt.
Voor de persoonlijke methode van John: pas verdiende punten/cashbacks bij
inwisseling toe op de nieuwe aankoop. Onderliggende saldoadministratie volgt later.
Een toekomstige RewardLedger moet earned/redeemed/expired/adjusted apart vastleggen
en redemption-ID's uniek aan betalingen of kortingen koppelen; geen dubbelgebruik.
  
Bij bevestigen: controleer factuur, nominale betalingen en allocaties.
Economische kost = factuurbedrag - niet op factuur/tender verwerkte RewardRedeemed
- som(payment.amount - economicCost), mits de relevante gegevens bekend zijn.
Verdeel het economische verschil over de regels volgens expliciete keuze
(standaard naar netto regelwaarde; handmatig indien gewenst); alloceer per exemplaar.
Som costBasisAmount over nieuwe items = bevestigde economische orderkost.
Geen handmatige overschrijving van bevestigde bedragen zonder audit-event en
herberekening. Verkoopresultaat = proceeds - fees - shippingCost - kostprijs.
Vergelijk valuta niet zonder bevestigde koers en koersdatum; cross-currency winst
en portfolio-conversie zijn uitgesteld. Markeer winst onbekend tot koers beschikbaar.
Refunds: bevestiging is apart van verkoop. Leg terugbetaalde nominale/economische
waarde vast; bij gedeeltelijke refund van behouden item herbereken cost basis
met audit. Bij volledige retour status Returned; bewaar oorspronkelijke kost,
rapporteer refund en retour als afzonderlijke gebeurtenissen, niet als verkoop.
Controleer dat bevestigde refunds niet meer kosten herstellen dan werkelijk gedragen,
en dat een verkocht item geen normale retour kan krijgen zonder correctie.

## Transactionele service-regels (nog te implementeren)
- Valideer eigenaar via server-side sessie; ownerId nooit vertrouwen uit request.
- Scope iedere read/write/import/background job op ownerId. Composite FK voorkomt
  relaties over eigenaars heen, maar geen ongeautoriseerde reads op zichzelf.
  Gebruik PostgreSQL RLS als extra beveiliging met gescheiden runtime/migratierol,
  transaction-local tenant context, fail-closed policies en integratietests.
- Alleen geautoriseerde werkers mogen de eigenaar afleiden uit vertrouwde taakmetadata.
- Bevestig order + allocaties + items in een transactie met idempotency key.
  Controleer geldigheid van valuta, totalen en hoeveelheid per aankoopregel.
- Eén bevestigd verkooprecord per exemplaar; vergrendel item of gebruik atomische
  statusupdate met condition Owned/ForSale en controleer affected rows.
  Snapshot kostprijs en hoeveelheid, update status, schrijf event in dezelfde transactie.
- Sets en minifiguren quantity=1; splits onderdelenlots met behoud van kostsom en herkomst.
- Verwijder geen bevestigde historie via gewone CRUD. Correcties en voids via audit.
  Verwijder/anonimiseer accountgegevens en private documenten via aparte privacyprocedure.
- Alle documenten zijn privé; minimale data, redactie, tijdelijke toegang, retentie,
  gecontroleerde upload en geen persoonlijke adressen of betalingsdata naar de catalogus.
- Gebruik rolgebaseerde append-only writes voor events, niet alleen conventies.
- Maak externe imports idempotent op stabiele externe IDs. Bestands-hash voorkomt
  identieke herimport, niet gewijzigde exports; bij onduidelijke matching: review.
  Externe gegroepeerde rijen (quantity > 1) hebben een toekomstige groepsmapping nodig.
- Bron-extractie mag voorstellen genereren, nooit betaalde transacties zelf verzinnen.
- Beperk notities bij externe export per provider; eigen tekst niet afkappen.
  Bewaar de volledige notitie, toon voorvertoning en rapporteer overschrijding.
- Sla geen API-sleutels op in deze modellen; gebruik versleutelde server-side opslag
  en per gebruiker afzonderlijke koppeling. Start read-only; activeer schrijven pas
  na permissies, gebruikersbevestiging, conflictcontrole en gecontroleerde retries.
- BrickEconomy is optionele bron. Lees voor productie de licentie/redistributieregels
  en beperk quota, gegevensdeling en caching volgens contract.
- Een zelfstandige waardetabel met bron, datum, valuta, conditie, geschat bedrag volgt
  pas zodra de marktdata- en licentiebron gekozen is. Marktwaarde is nooit kostprijs.

## Testplan (uit te voeren, niet uitgevoerd)
1. Eigenaar A kan geen order, collectie of item van B lezen, wijzigen of koppelen.
2. Dezelfde set tweemaal: één sealed €40, één used €30; twee exemplaren, €70.
3. Incomplete 60197 van kringloop: onbekende aankoopprijs blijft NULL, conditie used,
   completeness Incomplete. Onbekende box/instructies blijven Unknown.
4. Bruto €25,99 - €5,20 korting = €20,79.
5. Factuur €64,98 met drie regels €13,32 + €35 + €16,66;
   geen tweede aftrek van al verwerkte korting.
6. €50 factuur, €20 gratis reward tender, €30 geld: economische kost €30.
   €20 gekocht cadeautegoed + €30 geld: €50 kost (kaart volledig betaald).
7. Twee regels van €10, korting €0,01: één deterministische restcent; som €19,99.
8. Factuur €76,47 met vier producten maar zonder regelprijzen: review, geen gokken.
9. Zelfde CSV opnieuw: geen extra items. Nieuwe versie: match externe ID's, review twijfel.
10. Twee gelijktijdige verkopen van dezelfde set: maximaal één bevestiging.
11. Verkoop andere valuta: geen onterechte winst.
12. Gratis promotieset €0 onderscheiden van onbekende kost.
13. Retour met terugbetaling: status Returned, geen dubbele aftrek in rapport.
14. Bronbewijs met adres of betaalgegevens: niet publiek en niet in AI logs.
15. Bij alle bedragen: behandel expliciete cadeaubonbetalingen als betaalwijze,
    geen tweede factuurkorting.
