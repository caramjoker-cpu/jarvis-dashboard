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
<small>JARVIS　 /　 SPORT</small><h1>Relier Apple Santé sans Mac</h1>
<p>Ce guide ne connecte aucun compte. Tu contrôles chaque étape. Garde tes clés privées. Ne les envoie ni dans le chat ni sur GitHub.</p>
<section><h2>1 · Préparer l’iPhone</h2>
<p>Installe <a href="https://apps.apple.com/fr/app/health-auto-export-json-csv/id1115567069" target="_blank" rel="noopener">Health Auto Export</a>. La fonction REST demande Premium. Vérifie le prix proposé avant tout achat. Tu peux préparer le relais avant de t’abonner.</p>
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
<section><h2>4 · Programmer deux envois</h2>
<p>Dans Health Auto Export → Automations, crée deux automatisations REST API. Donne à Santé uniquement les autorisations de lecture nécessaires. Les deux utilisent la même adresse <code>https://…workers.dev/health</code> en POST et le format JSON version 2. Ajoute l’en-tête <code>Authorization</code> avec la valeur <code>Bearer </code> suivie d’une espace et de la valeur de WRITE_TOKEN. Ne mets aucune clé dans l’URL.</p>
<ul><li><b>Health Metrics</b> — sélectionne uniquement les mesures souhaitées parmi pas, énergie active, temps d’exercice, distance marche/course, sommeil, fréquence au repos et à la marche, poids. Active Summarize Data et le regroupement par jour.</li>
<li><b>Workouts</b> — désactive les itinéraires GPS, les relevés détaillés et les métadonnées facultatives.</li></ul>
<p>Pour les deux, choisis la période Default (hier et aujourd’hui), désactive Batch Requests et Localize Units. Évite Since Last Sync, car chaque envoi remplace les totaux ou les entraînements des jours reçus. Un jour absent n’est pas supprimé. Lance un envoi manuel de chaque flux, puis règle par exemple une fréquence horaire. iOS peut différer l’envoi, notamment lorsque l’iPhone est verrouillé. <a href="https://help.healthyapps.dev/fr/health-auto-export/automations/rest-api">Guide officiel</a></p></section>
<section><h2>5 · Connecter l’iPad</h2>
<p>Dans Jarvis 0.15, ouvre Sport → Santé → Connecter Health Auto Export. Indique l’adresse du relais et READ_TOKEN seul. La reconnexion automatique conserve cette clé en clair dans le stockage du site. Toute autre application de la même origine peut y accéder. Privilégie une origine privée dédiée et un appareil de confiance. Sans cette option, reconnecte-toi après rechargement.</p>
<p>Jarvis relit le relais à l’ouverture, au retour et toutes les 15 minutes au premier plan. Compare les horodatages et une séance avec Santé après quelques minutes. En cas d’erreur 422, vérifie les unités, le format JSON et le regroupement quotidien. Les séances importées ne contiennent pas le détail des muscles. Les courses et sorties vélo reconnues colorent la carte.</p>
<p>Pour tout arrêter, coupe les deux automatisations, déconnecte le relais dans Jarvis, retire les droits dans Santé et supprime le Worker et son espace KV dédié. Déconnecter Jarvis seul ne supprime pas les données distantes.</p></section>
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
