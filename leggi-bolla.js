// Funzione "server intermedio": riceve la foto della bolla dal browser,
// chiama Google Gemini con la TUA chiave gratuita (mai visibile all'utente),
// e restituisce solo il risultato già interpretato.

const MODELLO = 'gemini-2.5-flash'; // modello con livello gratuito, adatto a lettura immagini

exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ errore: 'Metodo non consentito.' }) };
  }

  const chiaveApi = process.env.GEMINI_API_KEY;
  if (!chiaveApi) {
    return {
      statusCode: 500,
      body: JSON.stringify({ errore: "Chiave API non configurata sul server. Impostala nelle variabili d'ambiente di Netlify (GEMINI_API_KEY)." })
    };
  }

  let base64Immagine;
  try {
    const corpo = JSON.parse(event.body);
    base64Immagine = corpo.immagine;
    if (!base64Immagine) throw new Error('Immagine mancante.');
  } catch (err) {
    return { statusCode: 400, body: JSON.stringify({ errore: 'Richiesta non valida: immagine mancante o malformata.' }) };
  }

  const prompt = `Questa immagine è una bolla di consegna (documento di trasporto) di un fornitore per un ristorante.
Estrai SOLO i prodotti alimentari elencati con quantità, prezzo e lotto.
Rispondi ESCLUSIVAMENTE con un array JSON valido, senza testo prima o dopo, senza backtick:
[{"nome": "Nome prodotto", "lotto": "L2306A", "prezzo": 12.50, "quantita": 5}]
Regole: "prezzo" è al kg in euro (se sulla bolla è per pezzo/confezione, stima un prezzo al kg ragionevole). "quantita" è in kg. "lotto" è il numero/codice di lotto stampato accanto al prodotto (spesso preceduto da "Lotto", "Lot", "L.", o solo un codice alfanumerico); se non è presente o non è leggibile, usa stringa vuota "". Se un prezzo o una quantità non sono leggibili, non includere quel prodotto. Se non trovi nulla di leggibile, rispondi [].`;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODELLO}:generateContent`;

    const risposta = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': chiaveApi
      },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: 'image/jpeg', data: base64Immagine } }
          ]
        }]
      })
    });

    if (!risposta.ok) {
      const dettaglio = await risposta.text();
      return { statusCode: 502, body: JSON.stringify({ errore: 'Il servizio AI non ha risposto correttamente.', dettaglio }) };
    }

    const dati = await risposta.json();
    const parti = (dati.candidates && dati.candidates[0] && dati.candidates[0].content && dati.candidates[0].content.parts) || [];
    const testo = parti.map(p => p.text || '').join('').trim();
    const pulito = testo.replace(/```json|```/g, '').trim();

    let elenco;
    try {
      elenco = JSON.parse(pulito);
    } catch {
      return { statusCode: 200, body: JSON.stringify({ errore: 'Lettura non interpretabile. Riprova con una foto più nitida.' }) };
    }

    if (!Array.isArray(elenco)) elenco = [];

    const risultato = elenco
      .filter(r => r && r.nome)
      .map(r => ({
        nome: String(r.nome).trim(),
        lotto: r.lotto ? String(r.lotto).trim() : '',
        prezzo: parseFloat(r.prezzo) || 0,
        quantita: parseFloat(r.quantita) || 0
      }));

    return { statusCode: 200, body: JSON.stringify({ risultato }) };

  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ errore: 'Errore imprevisto nel server intermedio.', dettaglio: String(err) }) };
  }
};
