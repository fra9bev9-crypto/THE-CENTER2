// Funzione "archivio condiviso": chiunque apra il link dell'app legge e scrive
// qui lo stesso magazzino e le stesse ricette, tramite Netlify Blobs.

const { connectLambda, getStore } = require('@netlify/blobs');

const NOME_STORE = 'black-rabbit-dati';
const CHIAVE = 'stato';

exports.handler = async function (event) {
  connectLambda(event);
  const store = getStore({ name: NOME_STORE, consistency: 'strong' });

  if (event.httpMethod === 'GET') {
    try {
      const stato = await store.get(CHIAVE, { type: 'json' });
      return {
        statusCode: 200,
        body: JSON.stringify(stato || { ingredienti: [], ricette: [] })
      };
    } catch (err) {
      return { statusCode: 500, body: JSON.stringify({ errore: 'Impossibile leggere i dati condivisi.', dettaglio: String(err) }) };
    }
  }

  if (event.httpMethod === 'POST') {
    try {
      const corpo = JSON.parse(event.body);
      const stato = {
        ingredienti: Array.isArray(corpo.ingredienti) ? corpo.ingredienti : [],
        ricette: Array.isArray(corpo.ricette) ? corpo.ricette : [],
        aggiornatoIl: new Date().toISOString()
      };
      await store.setJSON(CHIAVE, stato);
      return { statusCode: 200, body: JSON.stringify({ ok: true, aggiornatoIl: stato.aggiornatoIl }) };
    } catch (err) {
      return { statusCode: 500, body: JSON.stringify({ errore: 'Impossibile salvare i dati condivisi.', dettaglio: String(err) }) };
    }
  }

  return { statusCode: 405, body: JSON.stringify({ errore: 'Metodo non consentito.' }) };
};
