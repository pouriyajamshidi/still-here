// Still Here - keeps YouTube and YouTube Music playing by answering the
// "Video paused. Continue watching?" dialog and by never letting the page
// look idle in the first place.
//
// This script runs in the page's own JavaScript world (see "world" in
// manifest.json), which is what makes the overrides below visible to
// YouTube's own code.
//
// Everything sits inside a function, so our names can not clash with YouTube's.

(() => {
    const ACTIVITY_INTERVAL_MS = 60000;
    const SAFETY_SCAN_MS = 5000;

    function log(message) {
        console.log(`${new Date().toLocaleString()}: [Still Here] - ${message}`);
    }

    // Browsers do not draw hidden tabs, so there an open dialog has no size yet. We
    // ask YouTube's popup if it is open, and only look at the screen if it can't say.
    function isOpen(dialog) {
        const popup = dialog.closest('tp-yt-paper-dialog');

        if (typeof popup?.opened === 'boolean') {
            return popup.opened;
        }

        return dialog.getClientRects().length > 0;
    }

    // YouTube uses the same element for all of its confirm dialogs. The data behind
    // ours says "ACKNOWLEDGE_YOUTHERE" and "PLAY_PLAYER" in every language. If that
    // data is ever gone, we go by shape: ours is the one without a cancel button.
    function isContinueWatchingDialog(dialog) {
        if (dialog.data) {
            return /YOU_?THERE|PLAY_PLAYER/i.test(JSON.stringify(dialog.data));
        }

        const cancelButton = dialog.querySelector('#cancel-button');

        return cancelButton === null || getComputedStyle(cancelButton).display === 'none';
    }

    function findYouTubeButton() {
        for (const dialog of document.querySelectorAll('yt-confirm-dialog-renderer')) {
            if (isOpen(dialog) && isContinueWatchingDialog(dialog)) {
                return dialog.querySelector('#confirm-button button');
            }
        }

        return null;
    }

    // YouTube Music gives the dialog an element of its own, so finding it is easy.
    function findYouTubeMusicButton() {
        for (const dialog of document.querySelectorAll('ytmusic-you-there-renderer')) {
            if (isOpen(dialog)) {
                return dialog.querySelector('button');
            }
        }

        return null;
    }

    // YouTube only plays on once the dialog is gone from the screen, which never
    // happens in a hidden tab. So we press play ourselves.
    function resumeVideo() {
        document.querySelector('#movie_player')?.playVideo?.();
    }

    function dismissDialog() {
        const button = findYouTubeButton() || findYouTubeMusicButton();

        if (button === null) {
            return;
        }

        button.click();
        resumeVideo();
        log('dismissed the "Continue watching?" dialog');
    }

    // YouTube decides that you left by looking at document.visibilityState and at
    // window._lact, the time of your last mouse or keyboard activity.
    function stayVisible() {
        for (const name of ['visibilityState', 'webkitVisibilityState']) {
            Object.defineProperty(document, name, { get: () => 'visible', configurable: true });
        }

        for (const name of ['hidden', 'webkitHidden']) {
            Object.defineProperty(document, name, { get: () => false, configurable: true });
        }

        for (const event of ['visibilitychange', 'webkitvisibilitychange']) {
            document.addEventListener(event, (e) => e.stopImmediatePropagation(), true);
        }
    }

    // YouTube only starts its own activity tracking if window._lact is not set yet,
    // so do not call this right at the start.
    function stayActive() {
        window._lact = Date.now();
    }

    // The dialog can show up at any time, so watch for it instead of polling hard.
    // The interval is only a safety net for the cases where an existing, hidden
    // dialog is simply shown again.
    function watchForDialog() {
        let pending = false;

        const check = () => {
            if (pending) {
                return;
            }

            pending = true;

            setTimeout(() => {
                pending = false;
                dismissDialog();
            }, 200);
        };

        new MutationObserver(check).observe(document, { childList: true, subtree: true });
        setInterval(check, SAFETY_SCAN_MS);
    }

    stayVisible();
    setInterval(stayActive, ACTIVITY_INTERVAL_MS);
    watchForDialog();
    // Embedded players get the same treatment, but only the main page says so.
    if (window.top === window) {
        log('watching for the "Continue watching?" dialog');
    }
})();
