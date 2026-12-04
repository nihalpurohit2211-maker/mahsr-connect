/* Read-only design reference, with the same sample timetable used by the build. */
function findJourneys(seed, from, to, mode) {
  if (from === to) return [];
  const minutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const edges = [];
  for (const run of seed.services) {
    if (mode !== 'both' && run.railType !== mode) continue;
    run.stops.forEach((a, start) => {
      run.stops.slice(start + 1).forEach((b, offset) => {
        const fare = run.segmentFares.slice(start, start + offset + 1).reduce((sum, n) => sum + n, 0);
        edges.push({from: a.station, to: b.station, dep: a.dep, arr: b.arr, id: run.id, type: run.railType, fare});
      });
    });
  }
  const journeys = [];
  for (const first of edges.filter(edge => edge.from === from)) {
    if (first.to === to) { journeys.push([first]); continue; }
    for (const second of edges) {
      if (first.to === second.from && second.to === to && first.id !== second.id &&
          minutes(second.dep) - minutes(first.arr) >= seed.minimumInterchangeMinutes) {
        journeys.push([first, second]);
      }
    }
  }
  return journeys.sort((a,b) => a.at(-1).arr.localeCompare(b.at(-1).arr));
}
if (typeof module !== 'undefined') module.exports = findJourneys;
if (typeof document !== 'undefined') {
  function render() {
    const from = document.querySelector('#origin').value;
    const to = document.querySelector('#destination').value;
    const mode = document.querySelector('input[name=mode]:checked').value;
    const trips = findJourneys(window.sampleTrip, from, to, mode);
    document.querySelector('#count').textContent = trips.length + (trips.length === 1 ? ' journey' : ' journeys');
    const list = document.querySelector('#results');
    list.replaceChildren();
    if (!trips.length) list.textContent = 'No matching services in this sample. Try Boisar to Ahmedabad.';
    for (const legs of trips) {
      const row = document.createElement('div');
      row.className = 'result';
      const info = document.createElement('div');
      const times = document.createElement('strong');
      times.textContent = legs[0].dep + ' – ' + legs.at(-1).arr;
      const detail = document.createElement('p');
      detail.textContent = legs.map(x=>x.id+' · '+(x.type === 'bullet'?'Bullet':'Regular')).join(' → ') +
        (legs.length===1?' · Direct':' · Change in Surat');
      const fare = document.createElement('strong');
      fare.textContent = '₹'+legs.reduce((n,x)=>n+x.fare,0).toLocaleString('en-IN');
      info.append(times, detail); row.append(info, fare); list.append(row);
    }
  }
  document.querySelector('#search').addEventListener('submit', event=>{event.preventDefault();render();});
  document.querySelector('#search').addEventListener('change',render);
  render();
}
