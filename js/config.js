// Instellingen van GeZC Wrapped. Pas deze aan zonder de rest van de code te hoeven begrijpen.
export const CONFIG = {
   // het jaar van de Wrapped en het jaar waarmee we vergelijken
   JAAR: 2026,
   VORIG_JAAR: 2025,

   // Helios API, wordt bij het starten gelezen uit wrapped.config.json (zoals Pegasus met assets/pegasus.config.json).
   // Productie: "/helios/" (zelfde domein als Mijn Zweefvliegclub), lokaal: "http://localhost:3000/"
   API_URL: '/helios/',

   // het thuisveld, vluchten elders tellen als "op reis"
   THUISVELD: /terlet|EHTL/i,

   // velden in het buitenland (VELD is de omschrijving uit ref_types, groep Vliegveld)
   BUITENLAND: /hodkovic|LKHD|tsjech|czech|frankrijk|france|duitsland|germany|oostenrijk|austria|spanje|spain|itali|zwitser|poland|polen|LK[A-Z]{2}|^LF|^ED|^LO|^LE|^LI|^LS|^EP/i,

   // het "veld" voor vluchten op een onbekende plek (Elders ...): telt als reis, maar heeft geen naam
   ELDERS: /^elders\b/i,

   // het zomerkamp
   KAMP: /hodkovic|LKHD/i,

   // avondvliegen: het "veld" Avondvliegen 2026, of op Terlet doordeweeks gestart vanaf deze tijd
   AVOND_VELD: /avondvlieg/i,
   AVOND_VANAF: '17:30',

   // wedstrijden staan in de startlijst als "veld" (ref_types groep 9), bijv. NK of SGP
   WEDSTRIJD: /^NK\b|\bNK$|SGP|wedstrijd|kampioen|competitie|grand prix|\bcup\b|DMST|regionale/i,

   // export met de clubtotalen per vliegdag (geen namen), gemaakt met export-club.mjs. Ontbreekt het bestand, dan
   // vervalt alleen de "drukste clubdag"
   CLUB_EXPORT: 'wrapped.club.json',

   // bekijkmodus: een beheerder, CIMT of instructeur kan de Wrapped van een ander lid openen om te controleren.
   // Alleen aan via wrapped.config.json ("bekijkAls": true) of BEKIJK_ALS=1 bij serve.mjs, standaard uit
   BEKIJK_ALS: false,

   // diensten (ref_types groep 18) samengevoegd tot rollen voor de dienstenkaart, in deze volgorde
   DIENST_ROLLEN: [
      {rol: 'Instructeur', emoji: '🎓', patroon: /DDI|instructeur/i},
      {rol: 'Startleider', emoji: '📋', patroon: /startleider/i},
      {rol: 'Lierist', emoji: '⚡', patroon: /^(?!.*hulp).*lierist/i},
      {rol: 'Hulplierist', emoji: '🔌', patroon: /hulplierist/i},
      {rol: 'Sleepvlieger', emoji: '🛩️', patroon: /sleep/i},
      {rol: 'Gastenvlieger', emoji: '🤝', patroon: /gasten/i},
   ],

   // status types (ref_types groep 19)
   STATUS: {DBO: 1901, SOLIST: 1902, BREVET: 1903},

   // herkennen van mijlpalen in de progressiekaart (omschrijving van de competentie)
   COMPETENTIE_SOLO: /eerste solo/i,
   COMPETENTIE_BREVET: /brevet|praktijkexamen|PvB|vaardigheidsproef/i,

   // reistijd Terlet -> Hodkovice met de auto, voor een leuke vergelijking (in minuten)
   REISTIJD_HODKOVICE_MIN: 9 * 60,
};

// lees wrapped.config.json; ontbreekt het bestand, dan blijft API_URL '/helios/'
export async function laadConfig() {
   try {
      const res = await fetch('wrapped.config.json', {cache: 'no-store'});
      if (res.ok) {
         const json = await res.json();
         if (json.url) CONFIG.API_URL = json.url.endsWith('/') ? json.url : json.url + '/';
         if (json.bekijkAls === true) CONFIG.BEKIJK_ALS = true;
      }
   } catch { /* standaard houden */ }
}
