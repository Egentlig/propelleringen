const api = 'https://api.j4d.dev/v0/twitch/propellering';
const names = new Intl.ListFormat('nb-NO', {type: 'conjunction'});
const numbers = new Intl.NumberFormat('nb-NO');
const dates = new Intl.DateTimeFormat('nb-NO', {timeZone: 'Europe/Oslo', dateStyle: 'medium'});
const searchField = document.querySelector('#search');
const daysButton = document.querySelector('#daysButton');
const ranksButton = document.querySelector('#ranksButton');
const more = document.querySelector('#more');
const days = document.querySelector('#days');
const ranks = document.querySelector('#ranks');
const headings = Array.from(days.querySelectorAll('th'), heading => heading.textContent);
let summaries = [];
let averages = [];
let filteredDays = [];

function setupAnimation() {
    const button = document.querySelector('#motion');
    const image = button.querySelector('img');
    const canvas = button.querySelector('canvas');
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

    function pause(paused) {
        if (!image.naturalWidth) return;
        if (paused) canvas.getContext('2d').drawImage(image, 0, 0);
        image.hidden = paused;
        canvas.hidden = !paused;
        button.title = paused ? 'Start animasjonen' : 'Sett animasjonen på pause';
        button.setAttribute('aria-label', button.title);
    }

    function applyPreference() {
        pause(reducedMotion.matches);
    }

    if (image.complete && image.naturalWidth) applyPreference();
    else image.addEventListener('load', applyPreference, {once: true});
    button.addEventListener('click', () => pause(!image.hidden));
    reducedMotion.addEventListener('change', applyPreference);
}

function showToday(summary) {
    document.querySelector('.ring').style.setProperty('--value', `${summary.averagePercentage}%`);
    document.querySelector('#todayAverage').textContent = `${summary.averagePercentage} %`;
    document.querySelector('#todayCount').textContent = `${summary.count} ${summary.count === 1 ? 'propell' : 'propeller'}`;
    document.querySelector('#topPercent').textContent = `${summary.highest.percentage} %`;
    document.querySelector('#topNames').textContent = names.format(summary.highest.chatters);
    document.querySelector('#bottomPercent').textContent = `${summary.lowest.percentage} %`;
    document.querySelector('#bottomNames').textContent = names.format(summary.lowest.chatters);
}

function showRecord(selector, record, color) {
    const duration = document.createElement('small');
    duration.className = color;
    duration.textContent = `${record.count} ${record.count === 1 ? 'dag' : 'dager'}`;
    document.querySelector(selector).replaceChildren(names.format(record.chatters) || '–', duration);
}

function showHistory(history) {
    document.querySelector('#total').textContent = numbers.format(history.count);
    document.querySelector('#average').textContent = `${history.averagePercentage} %`;
    showRecord('#mostTop', history.mostDaysAtTop, 'high');
    showRecord('#mostBottom', history.mostDaysAtBottom, 'low');
    summaries = history.dailySummaries.map(summary => ({
        ...summary,
        displayDate: dates.format(new Date(summary.date))
    }));
    averages = history.highestAverages.map((entry, index) => ({...entry, rank: index + 1}));
    render();
}

function createRow(label) {
    const row = document.createElement('tr');
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = label;
    row.append(heading);
    return row;
}

function addResult(row, result, color) {
    const percentage = document.createElement('strong');
    percentage.className = color;
    percentage.textContent = `${result.percentage} %`;
    row.insertCell().append(percentage, names.format(result.chatters));
}

function appendDays() {
    const body = days.querySelector('tbody');
    const start = body.rows.length;
    for (const summary of filteredDays.slice(start, start + 30)) {
        const row = createRow(summary.displayDate);
        addResult(row, summary.highest, 'high');
        addResult(row, summary.lowest, 'low');
        row.insertCell().textContent = `${summary.averagePercentage} %`;
        row.insertCell().textContent = summary.count;
        for (const cell of row.cells) cell.dataset.label = headings[cell.cellIndex];
        body.append(row);
    }
    more.hidden = body.rows.length >= filteredDays.length;
    document.querySelector('#results').textContent = filteredDays.length
        ? `Viser ${body.rows.length} av ${filteredDays.length} ${filteredDays.length === 1 ? 'dag' : 'dager'}`
        : 'Ingen dager funnet.';
}

function render() {
    const query = searchField.value.trim().toLocaleLowerCase('nb-NO');
    const matches = value => value.toLocaleLowerCase('nb-NO').includes(query);
    if (!days.hidden) {
        filteredDays = summaries.filter(summary =>
            matches(summary.date) || matches(summary.displayDate) ||
            summary.highest.chatters.some(matches) || summary.lowest.chatters.some(matches)
        );
        days.querySelector('tbody').replaceChildren();
        appendDays();
        return;
    }

    more.hidden = true;
    const body = ranks.querySelector('tbody');
    body.replaceChildren();
    for (const entry of averages) {
        if (!entry.chatters.some(matches)) continue;
        const row = createRow(entry.rank);
        row.insertCell().textContent = names.format(entry.chatters);
        row.insertCell().textContent = `${entry.percentage} %`;
        body.append(row);
    }
    document.querySelector('#results').textContent = body.rows.length ? '' : 'Ingen treff på topplisten.';
}

function switchView(showDays) {
    if (showDays === !days.hidden) return;
    days.hidden = !showDays;
    ranks.hidden = showDays;
    daysButton.setAttribute('aria-pressed', String(showDays));
    ranksButton.setAttribute('aria-pressed', String(!showDays));
    const label = showDays ? 'Søk etter navn eller dato' : 'Søk etter navn';
    searchField.placeholder = `${label} …`;
    searchField.setAttribute('aria-label', label);
    searchField.value = '';
    render();
}

function setupSection(id, endpoint, renderData) {
    const status = document.querySelector(`#${id}Status`);
    const retry = document.querySelector(`#${id}Retry`);
    const loading = status.textContent;

    async function load() {
        retry.hidden = true;
        status.textContent = loading;
        try {
            const response = await fetch(`${api}/${endpoint}`);
            if (id === 'today' && response.status === 404) {
                status.textContent = 'Ingen propell i dag :(';
                return;
            }
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            renderData(await response.json());
            status.hidden = true;
            document.querySelector(`#${id}Data`).hidden = false;
        } catch (error) {
            console.error(error);
            status.textContent = id === 'today' ? 'Kunne ikke hente dagens propellering.' : 'Kunne ikke hente historikken.';
            retry.hidden = false;
        }
    }

    retry.addEventListener('click', load);
    load();
}

daysButton.addEventListener('click', () => switchView(true));
ranksButton.addEventListener('click', () => switchView(false));
searchField.addEventListener('input', render);
more.addEventListener('click', appendDays);
setupAnimation();
setupSection('today', 'dagens-propellering', showToday);
setupSection('history', 'historisk-propellering', showHistory);
