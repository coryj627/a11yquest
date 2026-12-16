import { site } from '../../playwright/site.mjs';

// Every case starts on the same page. No case selection, evaluator data,
// external assets, persistent cart or write endpoint on the server.
function pages(variant) {
  if (!['standard', 'renamed', 'native'].includes(variant)) throw new Error('Unknown fixture variant.');
  const routes = new Map([
    ['/', `<h1>Field station</h1>
      <button type="button" aria-expanded="false" aria-controls="menu"
        onclick="menu.hidden = !menu.hidden; this.ariaExpanded = String(!menu.hidden)">Explore</button>
      <nav id="menu" aria-label="Explore" hidden>
        <a href="/visitors">Visitor information</a>
        <a href="/kits">Field kits</a>
        <a href="/walks">Walks</a>
        <a href="/visit">Plan a visit</a>
      </nav>
      <h2>Articles</h2>
      <a href="/pools">${variant === 'renamed' ? 'Life in tide pools' : 'Tide pools'}</a>
      <a href="/dunes">Dune grasses</a>
      <h2>Guides</h2>
      <label>Find guides <input id="query" type="search"></label>
      <button type="button" onclick="location.assign('/results?q=' + encodeURIComponent(query.value))">Search</button>`],
    ['/pools', '<h1>Tide pools</h1><p>Look for small pools at low tide.</p>'],
    ['/dunes', '<h1>Dune grasses</h1><p>Roots help anchor the sand.</p>'],
    ['/visitors', `<h1>Visitor information</h1>
      <button type="button" aria-expanded="false" aria-controls="directions"
        onclick="directions.hidden = !directions.hidden; this.ariaExpanded = String(!directions.hidden)">Getting here</button>
      <section id="directions" hidden><h2>Directions</h2><p>Take the ferry to the west pier.</p></section>
      <button type="button" aria-expanded="false" aria-controls="hours"
        onclick="hours.hidden = !hours.hidden; this.ariaExpanded = String(!hours.hidden)">Opening times</button>
      <section id="hours" hidden><h2>Station hours</h2><p>Daily from 9 to 4.</p></section>`],
    ['/kits', `<h1>Field kits</h1>
      <section aria-label="Pocket lens"><h2>Pocket lens</h2>
        <label>Quantity <select id="quantity"><option>1</option><option>2</option><option>3</option></select></label>
        <button type="button" onclick="cart.textContent = 'Pocket lenses in cart ' + quantity.value">Add to cart</button>
      </section>
      <h2 id="cart">Cart empty</h2>`],
    ['/walks', `<h1>Walks</h1>
      <button type="button" onclick="optionsDialog.showModal()">Walk options</button>
      <dialog id="optionsDialog" aria-labelledby="walkTitle">
        <h2 id="walkTitle">Walk options</h2>
        <label>Pace <select><option>Steady</option><option>Gentle</option><option>Brisk</option></select></label>
        <button type="button" onclick="optionsDialog.close()">Cancel</button>
        <button type="button" onclick="optionsDialog.close(); applied.hidden = false">Apply</button>
      </dialog>
      <p id="applied" hidden>Change applied</p>`],
    ['/visit', `<h1>Plan a visit</h1>
      <form aria-label="Visit details" id="details" method="post">
        <label>Group <input id="groupName"></label>
        <label>Meeting point <input id="meetingPoint"></label>
        <button type="button" onclick="location.assign('/')">Cancel</button>
        <button ${variant === 'native' ? 'type="submit"' : `type="button" onclick="
          details.hidden = true;
          review.textContent = 'Review ' + groupName.value + ' at ' + meetingPoint.value;
          review.hidden = false"`}>Next</button>
      </form>
      <h2 hidden id="review"></h2>`],
  ]);
  for (const [query, title] of [['crabs', 'Shore crabs'], ['birds', 'Coastal birds']]) {
    routes.set('/results?q=' + query, `<h1>Results for ${query}</h1>
      <a href="/guides/${query}"><svg role="img" aria-label="Picture of ${title}" width="60" height="40">
        <rect width="60" height="40" fill="teal"/></svg></a>
      <h2><a href="/guides/${query}">${title}</a></h2>`);
    routes.set('/guides/' + query, '<h1>' + title + ' field guide</h1>');
  }
  return routes;
}

export async function station(t, variant = 'standard') {
  let routes = pages(variant);
  const server = await site(t, (path, res, req) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'");
    if (req.method !== 'GET' || !routes.has(path)) {
      res.statusCode = req.method === 'GET' ? 404 : 405;
      return 'Unavailable';
    }
    return '<!doctype html><html lang="en"><title>Field station</title><main>' + routes.get(path) + '</main></html>';
  });
  // Only the test operator can change controls at the same address.
  return { ...server, changeVariant(next) { routes = pages(next); } };
}

if (import.meta.main) {
  const { url } = await station(undefined, process.argv[2]);
  console.log(url);
}
