'use strict';

window.addEventListener('load', () => {
    const unix = document.querySelector('.js-unix');
    const iso8601 = document.querySelector('.js-iso8601');
    const calendar = document.querySelector('.js-flatpicker');
    const millisecondsCheckbox = document.querySelector('.js-isMilliseconds');

    const MINUTE = 60 * 1000;

    let useMilliseconds = millisecondsCheckbox.checked;

    // Milliseconds since the epoch. Never read this back from flatpickr after
    // setDate(): it stores local hours, which name two instants when the clocks
    // go back.
    let instant;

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
        if (source !== calendar) {
            datepicker.setDate(isValid ? date : null);
        }
    }

    function readUnix() {
        show(Math.round(unix.value * (useMilliseconds ? 1 : 1000)), unix);
    }

    function readISO() {
        const parsed = Date.parse(iso8601.value);
        show(isNaN(parsed) ? instant : parsed);
    }

    function readCalendar([date]) {
        // Of two instants with the same local time, take the one on the
        // current side of the clock change.
        const offset = new Date(instant).getTimezoneOffset();
        const sameSide = new Date(
            +date + (offset - date.getTimezoneOffset()) * MINUTE);
        const picked = sameSide.getTimezoneOffset() === offset ? sameSide : date;

        // flatpickr also reports a value when a time field only loses focus.
        if (Math.floor(picked / MINUTE) !== Math.floor(instant / MINUTE)) {
            show(+picked, calendar);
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
            .getData('text');
        if (paste.match(/^\d+$/)) {
            unix.value = +paste;
            readUnix();
        }
    }

    /* Setup */
    unix.classList.toggle('timestamp--milliseconds', useMilliseconds);
    show(Math.floor(Date.now() / 1000) * 1000);

    unix.addEventListener('input', readUnix);
    iso8601.addEventListener('change', readISO);
    millisecondsCheckbox.addEventListener('change', changeMilliseconds);
    document.addEventListener('paste', catchPaste);
});
