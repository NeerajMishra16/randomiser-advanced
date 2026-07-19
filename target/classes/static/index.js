console.log("hello from JS!")

var users = [
    {
        "name" : "John Doe",
        "gender" : "Male",
        "img" : "john.png"
    },
    {
        "name" : "Jane Doe",
        "gender" : "Female",
        "img" : "jane.png"
    }
]

var id = 0;
var spinning = false;

// shared pool that both Toggle User and Random User walk through, in order
var pool = [];
var poolIndex = -1;

var els = {};
function cacheEls(){
    els.card = document.getElementById("card");
    els.info = document.getElementById("info");
    els.actions = document.getElementById("actions");
    els.img = document.getElementById("user-image");
    els.name = document.getElementById("user-name");
    els.gender = document.getElementById("user-gender");
}
document.addEventListener("DOMContentLoaded", function(){
    cacheEls();
    ensurePool(20); // warm the pool in the background so buttons feel instant
});

/* ---------------- audio: a synthesized spin sound, no external file needed ---------------- */
var audioCtx = null;
function getAudioCtx(){
    if (!audioCtx) {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
}
// one short "tick" - pitch/volume passed in so it can rise/fall with spin speed
function playTick(pitch, volume){
    var ctx = getAudioCtx();
    if (!ctx) return;
    try {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.value = pitch;
        gain.gain.setValueAtTime(volume, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.06);
    } catch (e) { /* ignore - audio is a nice-to-have, never block the spin on it */ }
}

/* ---------------- pool management ---------------- */
// makes sure there are at least `minAhead` unseen users left in the pool;
// fetches more from randomuser.me if not (fire-and-forget friendly - callers can await or not)
async function ensurePool(minAhead){
    if (pool.length - (poolIndex + 1) >= minAhead) return;
    try {
        var res = await fetch("https://randomuser.me/api/?results=25&inc=name,gender,picture&noinfo");
        var data = await res.json();
        var mapped = data.results.map(function(u){
            return {
                photo: u.picture.large,
                name: u.name.first + " " + u.name.last,
                gender: u.gender.charAt(0).toUpperCase() + u.gender.slice(1)
            };
        });
        pool = pool.concat(mapped);
    } catch (e) {
        console.warn("Could not fetch more random users (offline?).", e);
    }
}

function showLocalUser(index){
    els.card.classList.remove("final");
    els.actions.classList.remove("hidden");
    els.info.classList.remove("hidden");
    els.img.src = users[index].img;
    els.name.textContent = users[index].name;
    els.gender.textContent = users[index].gender;
}

function showPoolUser(user){
    els.card.classList.add("final");
    els.img.src = user.photo;
    els.name.textContent = user.name;
    els.gender.textContent = user.gender;
    els.info.classList.remove("hidden");
    els.actions.classList.remove("hidden");
}

/* ---------------- Toggle User: steps forward through the pool, in order, no animation ---------------- */
function toggleUser(){
    if (spinning) return;

    if (pool.length === 0) {
        // pool hasn't loaded yet (e.g. offline, or first paint) - fall back to the two local users
        id = (id + 1) % 2;
        showLocalUser(id);
        return;
    }

    poolIndex = (poolIndex + 1) % pool.length;
    showPoolUser(pool[poolIndex]);

    // top up the pool quietly if we're getting close to the end
    if (pool.length - poolIndex < 8) ensurePool(20);
}

/* ---------------- Random User: spins, lands on the next pool entry ---------------- */
async function randomUser(){
    if (spinning) return;
    spinning = true;

    els.actions.classList.add("hidden");
    els.info.classList.add("hidden");
    els.card.classList.remove("final");
    els.img.classList.add("spin-fast");

    await ensurePool(20);

    var target, reelPhotos;
    if (pool.length > 0) {
        poolIndex = (poolIndex + 1) % pool.length;
        target = pool[poolIndex];
        reelPhotos = pool.map(function(u){ return u.photo; });
    } else {
        // offline fallback - pick one of the two local users up front
        var localId = Math.round(Math.random());
        target = { photo: users[localId].img, name: users[localId].name, gender: users[localId].gender };
        reelPhotos = [users[0].img, users[1].img];
    }

    spin(reelPhotos, 0, 55, target.photo, function(){
        landFinal(target);
    });
}

// walks through `photos`, swapping the image faster than a person can read it,
// then geometrically slows down each step until it crosses ~420ms - that
// deceleration is what reads as "landing" rather than just stopping abruptly.
// a tick sound plays on every swap, getting lower and quieter as it slows down.
function spin(photos, i, delay, finalPhoto, done){
    var next = delay * 1.18;
    var landing = next >= 420;

    // on the very last frame, show the exact photo landFinal() is about to
    // display - never a random reel photo - so there's no swap at the end
    els.img.src = landing ? finalPhoto : photos[i % photos.length];

    var speedFraction = Math.max(0, Math.min(1, 1 - (delay - 55) / (420 - 55))); // 1 = fast, 0 = slow
    playTick(500 + speedFraction * 500, 0.05 + speedFraction * 0.07);

    if (!landing) {
        if (next > 180) els.img.classList.remove("spin-fast");
        setTimeout(function(){ spin(photos, i + 1, next, finalPhoto, done); }, delay);
    } else {
        setTimeout(done, delay);
    }
}

function landFinal(user){
    els.img.classList.remove("spin-fast");
    els.img.src = user.photo;
    els.name.textContent = user.name;
    els.gender.textContent = user.gender;

    // switch to the horizontal "landed" layout and fade info/buttons back in
    // all at once - CSS transitions handle the timing, no artificial delay
    els.card.classList.add("final");
    els.info.classList.remove("hidden");
    els.actions.classList.remove("hidden");
    spinning = false;
}