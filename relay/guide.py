from pathlib import Path
from html import escape
root=Path(__file__).resolve().parent
(root.parent/'sante.html').write_text("""<!doctype html>
<html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Jarvis · Relier Apple Santé</title>
<style>
*{box-sizing:border-box}body{font:17px/1.55 system-ui;margin:0 auto;padding:24px;max-width:780px;background:#10111e;color:#f1eeff}
h1{font-size:clamp(28px,5vw,44px);line-height:1.15}h2{font-size:22px}section{border:1px solid #ffffff26;border-radius:20px;padding:20px;background:#1b1b2e;margin:20px 0}
a,code,b{color:#d1c5ff}button,input,textarea{font:inherit;padding:12px;border:0;border-radius:12px;margin:6px 0;max-width:100%}button{background:#ccbaff;color:#221c3c;cursor:pointer;font-weight:600}textarea,input{width:100%;background:#0d0e18;color:white;font:14px monospace}label{display:block;margin-top:12px}summary{cursor:pointer}small{color:#c6c3d6}li{margin:10px 0}code{overflow-wrap:anywhere}
</style>
<small>JARVIS　 /　 SPORT</small><h1>Relier Apple Santé gratuitement</h1>
<p>Ce guide ne connecte aucun compte. Tu contrôles chaque étape. Garde tes clés privées. Ne les envoie ni dans le chat ni sur GitHub.</p>
<section><h2>1 · Préparer l’iPhone</h2>
<p>Utilise <b>Raccourcis</b>, l’app gratuite d’Apple, et le forfait <b>Workers Free</b> de Cloudflare. Aucun Mac ni abonnement nécessaire. Si une offre payante est proposée, reste sur Free. En cas de dépassement du quota gratuit, les opérations peuvent échouer. <a href="https://developers.cloudflare.com/kv/platform/pricing/">Consulter les quotas</a>.</p>
<p>Le relais proposé utilise ton compte Cloudflare. Cloudflare traite le JSON déchiffré pendant la requête. Seuls les résumés sélectionnés sont enregistrés, chiffrés en AES-GCM dans Workers KV. Ce n’est pas un chiffrement de bout en bout. Le nom des entrées indique leur date et leur catégorie. Elles expirent 30 jours après leur dernière écriture. Vérifie le forfait et les quotas de ton compte.</p></section>
<section><h2>2 · Créer trois clés privées</h2>
<p>Ces clés sont générées sur cet appareil, sans envoi réseau ni sauvegarde par le guide. Enregistre-les dans ton gestionnaire de mots de passe avant de fermer ou recharger cet onglet.</p>
<button id="gen">Générer sur cet appareil</button><div id="keys"></div></section>
<section><h2>3 · Configurer Cloudflare</h2>
<p>Sur iPad, ouvre <a href="https://dash.cloudflare.com/" target="_blank" rel="noopener">Cloudflare</a>. Crée un espace Workers KV vide dédié à Jarvis. Dans Workers &amp; Pages, crée un Worker simple et déploie le modèle initial.</p>
<ol><li>Dans Bindings, ajoute cet espace KV sous le nom exact <code>HEALTH</code>.</li>
<li>Dans Settings → Variables and Secrets, crée trois entrées de type Secret, <code>WRITE_TOKEN</code>, <code>READ_TOKEN</code> et <code>STORAGE_KEY</code>. Utilise les valeurs distinctes de l’étape 2. Changer la clé de stockage rend les anciens résumés illisibles.</li>
<li>Ajoute une variable texte <code>JARVIS_ORIGIN</code>. Pour la version publiée, mets <code>https://caramjoker-cpu.github.io</code> sans chemin ni barre finale. Pour un test privé, mets uniquement l’origine de l’aperçu Jarvis. N’utilise que des données fictives dans l’aperçu.</li>
<li>Désactive les journaux facultatifs et les prévisualisations du Worker. Dans Edit code, remplace le modèle par le code ci-dessous, puis déploie. Note l’adresse HTTPS du Worker terminée par <code>/health</code>. Ouvrir cette adresse sans clé doit renvoyer 401. Une erreur 503 indique une configuration incomplète ou un problème de stockage.</li></ol>
<details><summary>Code du Worker</summary><textarea readonly id="worker" rows="8">"""+escape((root/'worker.mjs').read_text())+"""</textarea><button data-copy="worker">Copier le code</button></details></section>
<section><h2>4 · Créer « Jarvis Santé » dans Raccourcis</h2>
<p>Commence par les pas. Les intitulés varient selon iOS. Le raccourci est à créer une fois sur l’iPhone. Aucun téléchargement de raccourci tiers n’est nécessaire.</p>
<ol><li>Dans <b>Raccourcis</b>, touche + et nomme le raccourci « Jarvis Santé ».</li>
<li>Ajoute <b>Date actuelle</b>, puis <b>Formater la date</b>. Format personnalisé <code>yyyy-MM-dd</code>, sans heure. Utilise cette date formatée comme variable <b>Jour</b>.</li>
<li>Cherche « Santé » dans les actions. Ajoute <b>Rechercher des échantillons de santé</b>. Filtre le type sur Pas et la date de début sur aujourd’hui. Laisse la limite désactivée. Si plusieurs appareils enregistrent les pas, sélectionne une seule source si le filtre est disponible. La somme brute peut différer du total consolidé dans Santé.</li>
<li>Ajoute <b>Obtenir les détails des échantillons de santé</b>, choisis Valeur, puis <b>Calculer les statistiques</b> → Somme. Nomme le résultat <b>TotalPas</b>. Si la sortie contient une unité, utilise « Obtenir les nombres de l’entrée ». Si aucun échantillon n’est disponible, utilise « Si » pour arrêter le raccourci avant l’envoi plutôt que transmettre zéro.</li>
<li>Ajoute <b>Obtenir le contenu de l’URL</b>. Utilise l’adresse HTTPS du Worker terminée par <code>/health</code>. Dans les options, choisis <b>POST</b> et corps <b>JSON</b>. Ajoute l’en-tête <code>Authorization</code> avec la valeur <code>Bearer TA_CLE</code>. Remplace TA_CLE par WRITE_TOKEN en conservant une seule espace. Ne partage jamais ce raccourci une fois la clé saisie.</li>
<li>Ajoute deux champs au corps JSON. <code>date</code> de type Texte reçoit la variable Jour. <code>pas</code> de type Nombre reçoit TotalPas. Insère les variables via le sélecteur au lieu de taper leur nom.</li>
<li>Pour tester sans mesure personnelle, remplace provisoirement TotalPas par <b>1234</b> et exécute seulement la date et l’envoi sur un relais de test. Utilise « Afficher le résultat » pour vérifier que <code>accepted</code> vaut 1. Retire cette action et rétablis la variable avant d’automatiser sur ton relais privé. N’envoie de vraies mesures qu’après avoir vérifié l’adresse et les permissions.</li></ol>
<details><summary>Autres mesures facultatives</summary>
<p>Ajoute les champs souhaités au <b>même envoi quotidien</b>. Chaque envoi remplace toutes les mesures de ce jour. Les jours précédents restent disponibles. Utilise des nombres sans unité et seulement les catégories proposées par ton iPhone.</p>
<ul><li><code>kcal</code> énergie active, <code>exercice</code> minutes d’exercice et <code>km</code> marche et course. Additionne les valeurs du jour d’une seule source après conversion dans la bonne unité.</li>
<li><code>repos</code> fréquence au repos et <code>marche</code> fréquence moyenne à la marche, en battements par minute. Prends la dernière valeur disponible du jour. Même principe pour <code>kg</code>, le poids en kilogrammes.</li>
<li><code>sommeil</code> attend une durée totale en minutes déjà calculée. Ne cumule pas les phases de sommeil avec le temps au lit. Garde l’import manuel si tu ne disposes pas de ce total.</li></ul></details>
<h3>Automatiser l’envoi</h3>
<p>Exécute le raccourci une première fois, iPhone déverrouillé, pour autoriser les accès nécessaires. Dans Automatisation → + → App, choisis une app que tu ouvres souvent, par exemple Santé, puis « Est ouverte » → « Exécuter immédiatement » → Jarvis Santé. Tu peux aussi utiliser « Heure de la journée » en soirée. Un iPhone verrouillé peut empêcher la lecture. En cas d’échec, relance le raccourci après déverrouillage. Les données reflètent le dernier envoi réussi.</p>
</section>
<section id="montre"><h2>4 bis · À la fin d’un exercice Apple Watch</h2>
<p>Configure d’abord le relais des étapes 2 et 3. Sur l’iPhone jumelé à la montre, prépare un raccourci par activité.</p>
<ol><li>Crée « Jarvis Course ». Reprends uniquement les actions Date actuelle, Formater la date et Obtenir le contenu de l’URL de l’étape 4. Garde le même en-tête privé et la méthode POST.</li>
<li>Dans le corps JSON, garde deux champs Texte. Pour <code>date</code>, insère la date formatée <code>yyyy-MM-dd</code>. Pour <code>activite</code>, saisis <code>course</code>. Ne mets aucun champ de mesure.</li>
<li>Duplique ce raccourci pour « Jarvis Vélo » et « Jarvis Musculation ». Remplace <code>course</code> par <code>velo</code> et <code>musculation</code> respectivement.</li>
<li>Dans Raccourcis → Automatisation → + → Exercice Apple Watch, sélectionne la fin de l’exercice et le type Course. Choisis « Exécuter immédiatement » puis « Jarvis Course ». Répète pour le vélo et la musculation avec les raccourcis correspondants. Choisis les types que tu lances sur la montre. Si ta version ne propose pas de filtre adapté, lance le raccourci correspondant à la main.</li>
<li>Après avoir connecté l’iPad, termine un exercice sur la montre et autorise l’accès au relais sur l’iPhone si demandé. Attends une minute puis actualise Sport → Santé. Dans Dernières séances, touche <b>Muscles</b> pour la musculation. Coche les groupes travaillés puis enregistre. Tu peux modifier ce choix sur l’iPad.</li></ol>
<p>Jarvis retient une activité de chaque type par jour, datée du jour de l’envoi. La course et le vélo colorent directement la carte. Ces raccourcis ne transmettent ni durée, ni distance, ni fréquence cardiaque de la séance. Les groupes choisis restent sur l’iPad.</p></section>
<section><h2>5 · Connecter l’iPad</h2>
<p>Dans Jarvis 0.16, ouvre Sport → Santé → Connecter Raccourcis. Indique l’adresse du relais et READ_TOKEN seul. La reconnexion automatique conserve cette clé en clair dans le stockage du site. Toute autre application de la même origine peut y accéder. Privilégie une origine privée dédiée et un appareil de confiance. Sans cette option, reconnecte-toi après rechargement.</p>
<p>Jarvis relit le relais à l’ouverture, au retour et toutes les 15 minutes au premier plan. Compare les horodatages et les pas avec Santé après quelques minutes. En cas d’erreur 422, vérifie les unités, le format JSON et le regroupement quotidien. Les séances importées ne contiennent pas le détail des muscles. Les courses et sorties vélo reconnues colorent la carte.</p>
<p>Pour tout arrêter, désactive tes automatisations, déconnecte le relais dans Jarvis, retire les droits dans Santé et supprime le Worker et son espace KV dédié. Déconnecter Jarvis seul ne supprime pas les données distantes.</p></section>
<script>
document.getElementById('gen').onclick=function(){
 this.disabled=true;
 for(const name of ['WRITE_TOKEN','READ_TOKEN','STORAGE_KEY']){
 const label=document.createElement('label'),input=document.createElement('input'),button=document.createElement('button');
 label.textContent=name;input.id=name;input.readOnly=true;input.type='password';
 input.value=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
 button.textContent='Copier '+name;button.dataset.copy=name;label.append(input);document.getElementById('keys').append(label,button);
 }
};
document.addEventListener('click',async e=>{const id=e.target.dataset.copy;if(!id)return;const field=document.getElementById(id);try{await navigator.clipboard.writeText(field.value);e.target.textContent='Copié'}catch{field.type='text';field.select();e.target.textContent='Copier manuellement'}});
</script></html>""")
