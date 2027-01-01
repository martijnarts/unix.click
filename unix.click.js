'use strict';

window.addEventListener('load', () => {
    const unix = document.querySelector('.js-unix');
    const iso8601 = document.querySelector('.js-iso8601');
    const timeZone = document.querySelector('.js-timeZone');
    const zoned = document.querySelector('.js-zoned');
    const calendar = document.querySelector('.js-flatpicker');
    const millisecondsCheckbox = document.querySelector('.js-isMilliseconds');

    const MINUTE = 60 * 1000;
    const DAY = 24 * 60 * MINUTE;
    const MAX_DATE = 8.64e15;
    const ISO_DATE = /([+-]\d{6}|\d{4})-?(\d\d)-?(\d\d)/;
    const ISO_TIME = /(\d\d):?(\d\d)(?::?(\d\d)(?:[.,](\d+))?)?/;
    const ISO_OFFSET = /(Z)|([+-])(\d\d)(?::?(\d\d))?/;
    const ISO_8601 = new RegExp(`^${ISO_DATE.source}`
        + `(?:[T ]${ISO_TIME.source}(?: ?(?:${ISO_OFFSET.source}))?)?$`, 'i');

    let useMilliseconds = millisecondsCheckbox.checked;

    // Milliseconds since the epoch. Never read this back from flatpickr after
    // setDate(): it stores local hours, which name two instants when the clocks
    // go back.
    let instant;
    let offsetFormat;

    const datepicker = flatpickr(calendar, {
        enableTime: true,
        inline: true,
        onValueUpdate: readCalendar,
    });

    function show(milliseconds, source) {
        instant = milliseconds;
        const date = new Date(instant);
        const isValid = !isNaN(date);

        if (source !== unix) {
            unix.value = useMilliseconds ? instant : instant / 1000;
        }
        iso8601.value = isValid ? date.toISOString() : '';
        zoned.value = isValid ? formatZoned(instant) : '';
        if (source !== calendar) {
            showCalendar(isValid);
        }
    }

    function showCalendar(isValid) {
        if (!isValid) {
            datepicker.setDate(null);
            return;
        }

        // The browser's own time zone may skip the hour to show, so flatpickr
        // gets the day at noon and the time goes straight into its fields.
        const wall = new Date(instant + offsetAt(instant));
        const day = new Date(2000, 0, 1, 12);
        day.setFullYear(
            wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate());
        datepicker.setDate(day);

        const hours = wall.getUTCHours();
        datepicker.hourElement.value = pad(hours % 12 || 12);
        datepicker.minuteElement.value = pad(wall.getUTCMinutes());
        datepicker.amPM.textContent = datepicker.l10n.amPM[hours < 12 ? 0 : 1];
    }

    // Milliseconds that the selected time zone is ahead of UTC.
    function offsetAt(milliseconds) {
        const inRange = Math.max(-MAX_DATE, Math.min(MAX_DATE, milliseconds));
        const name = offsetFormat.formatToParts(inRange)
            .find(({ type }) => type === 'timeZoneName').value;
        const [, sign, hours, minutes, seconds = 0] =
            name.match(/([+-])(\d+):(\d+)(?::(\d+))?/) || [, '+', 0, 0];
        return +`${sign}1` * ((hours * 60 + +minutes) * MINUTE + seconds * 1000);
    }

    // `wall` is a time in the selected zone, as if it were UTC.
    function fromWall(wall, preferredOffset = offsetAt(wall - DAY)) {
        const before = offsetAt(wall - DAY);
        const offset = [preferredOffset, before, offsetAt(wall + DAY)]
            .find((candidate) => offsetAt(wall - candidate) === candidate);
        // No match means that the clocks skip this time.
        return wall - (offset === undefined ? before : offset);
    }

    function formatZoned(milliseconds) {
        const offset = offsetAt(milliseconds);
        const wall = new Date(milliseconds + offset);
        if (isNaN(wall)) {
            return '';
        }
        const size = new Date(Math.abs(offset)).toISOString();
        return wall.toISOString().replace(/(\.000)?Z$/, '')
            + (offset < 0 ? '-' : '+')
            + size.slice(11, size.slice(17, 19) === '00' ? 16 : 19);
    }

    function pad(number) {
        return String(number).padStart(2, '0');
    }

    function addTimeZones() {
        const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
        timeZone.add(new Option(`Local (${local})`, local));
        timeZone.add(new Option('UTC', 'UTC'));

        const regions = {};
        for (const name of Intl.supportedValuesOf('timeZone')) {
            const [region, ...city] = name.split('/');
            if (!city.length) {
                continue;
            }
            if (!regions[region]) {
                regions[region] = document.createElement('optgroup');
                regions[region].label = region;
                timeZone.add(regions[region]);
            }
            regions[region].append(
                new Option(city.join('/').replace(/_/g, ' '), name));
        }
    }

    function changeTimeZone() {
        offsetFormat = new Intl.DateTimeFormat('en-US', {
            timeZone: timeZone.value,
            timeZoneName: 'longOffset',
        });
    }

    function readUnix() {
        show(Math.round(unix.value * (useMilliseconds ? 1 : 1000)), unix);
    }

    function readISO() {
        const parsed = parseISO(iso8601.value);
        show(isNaN(parsed) ? instant : parsed);
    }

    // Date.parse() differs between browsers for much of ISO 8601, and it reads
    // a time without an offset in the browser's zone, not in the selected one.
    function parseISO(text) {
        const [match, year, month, day, hours = '00', minutes = '00',
            seconds = '00', fraction = '', utc, sign, offsetHours,
            offsetMinutes = 0] = text.trim().match(ISO_8601) || [];
        if (!match || hours > 23 || offsetHours > 23 || offsetMinutes > 59) {
            return NaN;
        }

        const milliseconds = fraction.slice(0, 3).padEnd(3, '0');
        const wall = Date.parse(`${year}-${month}-${day}`
            + `T${hours}:${minutes}:${seconds}.${milliseconds}Z`);
        // Some browsers turn February 30 into March 2.
        if (isNaN(wall) || new Date(wall).getUTCDate() !== +day) {
            return NaN;
        }

        if (utc) {
            return wall;
        }
        if (sign) {
            return wall - +`${sign}1` * (offsetHours * 60 + +offsetMinutes) * MINUTE;
        }
        return fromWall(wall);
    }

    function readCalendar([date]) {
        const hours = datepicker.hourElement.value % 12
            + (datepicker.amPM.textContent === datepicker.l10n.amPM[1] ? 12 : 0);
        const wall = new Date(0);
        wall.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
        wall.setUTCHours(hours, datepicker.minuteElement.value);

        // Of two instants with the same local time, take the one on the
        // current side of the clock change.
        const picked = fromWall(+wall, offsetAt(instant));

        // flatpickr also reports a value when a time field only loses focus.
        if (Math.floor(picked / MINUTE) !== Math.floor(instant / MINUTE)) {
            show(picked, calendar);
        }
    }

    function changeMilliseconds() {
        useMilliseconds = millisecondsCheckbox.checked;
        unix.classList.toggle('timestamp--milliseconds', useMilliseconds);
        show(instant);
    }

    function catchPaste(event) {
        event.preventDefault();
        event.stopPropagation();

        const paste = (event.clipboardData || window.clipboardData)
            .getData('text')
            .trim();
        if (paste.match(/^\d+$/)) {
            unix.value = +paste;
            readUnix();
        } else if (!isNaN(parseISO(paste))) {
            show(parseISO(paste));
        }
    }

    /* Setup */
    unix.classList.toggle('timestamp--milliseconds', useMilliseconds);
    addTimeZones();
    changeTimeZone();
    show(Math.floor(Date.now() / 1000) * 1000);

    unix.addEventListener('input', readUnix);
    iso8601.addEventListener('change', readISO);
    timeZone.addEventListener('change', () => {
        changeTimeZone();
        show(instant);
    });
    millisecondsCheckbox.addEventListener('change', changeMilliseconds);
    document.addEventListener('paste', catchPaste);
});
