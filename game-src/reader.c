#include "reader.h"

#include <math.h>
#include <stdarg.h>
#include <stdio.h>
#include <string.h>

const char *const topic_names[TOPICS] = {"run", "build", "offer", "pool", "items", "chests", "map"};

static struct il2cpp il;
static const char *missing;

// ---- text

void put(struct text *t, const char *format, ...) {
    if (t->full) return;
    va_list args;
    va_start(args, format);
    int n = vsnprintf(t->s + t->n, TEXT_MAX - t->n, format, args);
    va_end(args);
    if (n < 0 || (size_t)n >= TEXT_MAX - t->n) t->full = 1;
    else t->n += (size_t)n;
}

// A game string as JSON text without the quotes. Broken surrogate pairs become "?".
static void put_string(struct text *t, void *string) {
    int32_t length = il.string_length(string);
    const uint16_t *s = il.string_chars(string);
    if (length > 64) length = 64;
    for (int32_t i = 0; i < length; i++) {
        uint32_t c = s[i];
        if (c >= 0xD800 && c < 0xDC00 && i + 1 < length && s[i + 1] >= 0xDC00 && s[i + 1] < 0xE000) c = 0x10000 + ((c - 0xD800) << 10) + (s[++i] - 0xDC00);
        else if (c >= 0xD800 && c < 0xE000) c = '?';
        if (c == '"' || c == '\\') put(t, "\\%c", (int)c);
        else if (c < 0x20) put(t, "\\u%04x", (unsigned)c);
        else if (c < 0x80) put(t, "%c", (int)c);
        else if (c < 0x800) put(t, "%c%c", (int)(0xC0 | c >> 6), (int)(0x80 | (c & 0x3F)));
        else if (c < 0x10000) put(t, "%c%c%c", (int)(0xE0 | c >> 12), (int)(0x80 | (c >> 6 & 0x3F)), (int)(0x80 | (c & 0x3F)));
        else put(t, "%c%c%c%c", (int)(0xF0 | c >> 18), (int)(0x80 | (c >> 12 & 0x3F)), (int)(0x80 | (c >> 6 & 0x3F)), (int)(0x80 | (c & 0x3F)));
    }
}

// ---- values that look wrong

#define NONE INT32_MIN // a number that is not there: never sent, and nothing wrong with it
#define ODD_MAX 32
static const char *odd[ODD_MAX];
static int odd_count, odd_told;

// Names are compared as pointers: each place in the code has its own text.
static void reject(const char *what) {
    for (int i = 0; i < odd_count; i++)
        if (odd[i] == what) return;
    if (odd_count < ODD_MAX) odd[odd_count++] = what;
}
const char *reader_rejected(void) { return odd_told < odd_count ? odd[odd_told++] : NULL; }

static int in(int32_t value, int32_t low, int32_t high) { return value >= low && value <= high; }
// Within its range, or noted for the log and left out.
static int sane(const char *what, int32_t value, int32_t low, int32_t high) {
    if (in(value, low, high)) return 1;
    if (value != NONE) reject(what);
    return 0;
}

// ---- objects
// Each place in the code that names a field looks its position up once and keeps it. A field sits at the same
// position in every subclass, so one lookup is enough. A null object gives null or NONE, never a crash.

struct slot {
    size_t at;
    int state; // 0 not looked up, 1 found, 2 not in this version
};

static char *member(void *object, const char *name, struct slot *slot) {
    if (!object) return NULL;
    if (!slot->state) {
        void *field = il.class_get_field_from_name(il.object_get_class(object), name);
        slot->state = field ? 1 : 2;
        if (field) slot->at = il.field_get_offset(field);
    }
    if (slot->state == 2) {
        missing = name;
        return NULL;
    }
    return (char *)object + slot->at;
}

#define MEMBER(object, name)                 \
    ({                                       \
        static struct slot slot_;            \
        member((object), (name), &slot_);    \
    })
#define PTR(object, name)                    \
    ({                                       \
        char *m_ = MEMBER(object, name);     \
        m_ ? *(void **)m_ : NULL;            \
    })
#define INT(object, name)                    \
    ({                                       \
        char *m_ = MEMBER(object, name);     \
        m_ ? *(int32_t *)m_ : NONE;          \
    })
#define FLOAT(object, name)                  \
    ({                                       \
        char *m_ = MEMBER(object, name);     \
        m_ ? *(float *)m_ : -1.0f;           \
    })
#define BOOL(object, name)                   \
    ({                                       \
        char *m_ = MEMBER(object, name);     \
        m_ ? *(uint8_t *)m_ != 0 : 0;        \
    })
#define AUTO(name) "<" name ">k__BackingField"

// C# arrays: length at 0x18, first element at 0x20.
static int32_t array_length(void *array) { return array ? *(int32_t *)((char *)array + 0x18) : 0; }
static char *array_data(void *array) { return (char *)array + 0x20; }

struct list {
    char *data; // whole numbers, objects or small structs, one after the other
    int count;
};
static struct list list_of(void *list) {
    void *items = PTR(list, "_items");
    int count = INT(list, "_size");
    if (!items || count < 0 || count > array_length(items)) count = 0;
    return (struct list){count ? array_data(items) : NULL, count};
}
static void *object_at(struct list l, int i) { return ((void **)l.data)[i]; }
static int32_t int_at(struct list l, int i) { return ((int32_t *)l.data)[i]; }

// Dictionary entries are {int hash, int next, key, value}. A hash below 0 marks a free one.
struct table {
    char *entries;
    int count;
};
static struct table table_of(void *dictionary) {
    void *entries = PTR(dictionary, "_entries");
    int count = INT(dictionary, "_count");
    if (!entries || count < 0 || count > array_length(entries)) count = 0;
    return (struct table){count ? array_data(entries) : NULL, count};
}
#define ENTRY 24 // hash, next, int key, 4 unused, object value
static int32_t entry_hash(char *entry) { return *(int32_t *)entry; }
static int32_t entry_key(char *entry) { return *(int32_t *)(entry + 8); }
static void *entry_object(char *entry) { return *(void **)(entry + 16); }

// ---- the game

static void *image_of(const char *wanted) {
    size_t count = 0, length = strlen(wanted);
    void **assemblies = il.domain_get_assemblies(il.domain_get(), &count);
    for (size_t i = 0; assemblies && i < count; i++) {
        void *image = il.assembly_get_image(assemblies[i]);
        const char *name = image ? il.image_get_name(image) : NULL;
        if (name && !strncmp(name, wanted, length) && (!name[length] || !strcmp(name + length, ".dll"))) return image;
    }
    return NULL;
}

// Static fields of a class. The class is looked up once; its fields each once, like those of objects.
struct holder {
    const char *space, *name;
    void *klass;
    int state;
};
static struct holder gm = {.space = "VampireSurvivors.Framework", .name = "GM"};
static struct holder selectable = {.space = "UnityEngine.UI", .name = "Selectable"};

static void *static_object(struct holder *h, const char *name, struct slot *slot) {
    if (!h->state) {
        void *image = image_of(h == &selectable ? "UnityEngine.UI" : "VampireSurvivors.Runtime");
        if (!image) return NULL; // the engine is still loading
        h->klass = il.class_from_name(image, h->space, h->name);
        h->state = h->klass ? 1 : 2;
    }
    if (h->state == 2) {
        missing = h->name;
        return NULL;
    }
    if (!slot->state) {
        void *field = il.class_get_field_from_name(h->klass, name);
        slot->state = field ? 1 : 2;
        if (field) slot->at = il.field_get_offset(field);
    }
    if (slot->state == 2) {
        missing = name;
        return NULL;
    }
    char *statics = il.class_get_static_field_data(h->klass);
    return statics ? *(void **)(statics + slot->at) : NULL;
}
#define STATIC(holder, name)                        \
    ({                                              \
        static struct slot slot_;                   \
        static_object(&(holder), (name), &slot_);   \
    })

// Unity objects outlive their destruction as an empty shell without its native half.
static void *alive(void *object) { return object && PTR(object, "m_CachedPtr") ? object : NULL; }

static void *core(void) { return alive(STATIC(gm, "Core")); }
// Player one. In co-op the others are not followed.
static void *hero(void) {
    struct list players = list_of(PTR(core(), "_mainCharacters"));
    return players.count ? alive(object_at(players, 0)) : NULL;
}

// The save data the run counts into, chosen as the game's PlayerOptions does.
static int adventure(void *data) {
    char *selected = MEMBER(data, AUTO("SelectedAdventureType"));
    return selected && *(uint8_t *)selected;
}
static void *config(int *in_adventure) {
    void *options = PTR(core(), "_playerOptions"), *data;
    *in_adventure = 0;
    data = PTR(options, "_currentAdventureSaveData");
    if (adventure(data)) {
        *in_adventure = 1;
        return data;
    }
    // 40K and Age of Sigmar track their own runs.
    data = PTR(options, "_currentSiloSaveData");
    return data ? data : PTR(options, "_mainGameConfig");
}

// What the big tables were last read for. Compared, never followed.
static void *run_now, *items_for, *chests_for;
static int32_t stage_now, chests_stage;
// Everything the level-ups of this run could offer so far. A reroll takes its cards off the game's list for a while.
// ---- topics

void reader_start(const struct il2cpp *functions) { il = *functions; }
const char *reader_missing(void) { return missing; }

int reader_stage(void) {
    if (!il.thread_current()) return 2; // the engine has not started on this thread yet
    missing = NULL;
    void *game = core();
    if (missing) reject("the game's main object: this version calls it something else");
    if (gm.state != 1) return 2;
    run_now = hero() ? game : NULL;
    if (!run_now) items_for = chests_for = NULL; // the next run may lie at the same place in memory
    stage_now = run_now ? INT(alive(PTR(game, "_stage")), "_stageType") : 0;
    return run_now ? 4 : 3;
}

int reader_due(enum topic topic, int turn, int has_body) {
    if (topic == ITEMS) return run_now && run_now != items_for;
    if (topic == CHESTS) return run_now && (run_now != chests_for || stage_now != chests_stage);
    if (topic == POOL || topic == MAP) return !has_body || turn % 2 == 0;
    return 1;
}

#define WEAPON_MAX 1000000 // the game's DLC number their weapons in steps of their own
static int weapon(const char *what, int32_t id) { return sane(what, id, 0, WEAPON_MAX); }

static void put_number(struct text *out, const char *name, const char *what, int32_t value, int32_t high) {
    if (sane(what, value, 0, high)) put(out, ",\"%s\":%d", name, value);
}
static void put_quoted(struct text *out, const char *name, const char *what, void *string) {
    if (!string || !sane(what, il.string_length(string), 1, 200)) return;
    put(out, ",\"%s\":\"", name);
    put_string(out, string);
    put(out, "\"");
}
// The list of StageData for a stage, one per minute; the first also holds its name.
static struct list stage_rows(int32_t type) {
    int in_adventure;
    config(&in_adventure);
    void *data = PTR(core(), "_dataManager");
    struct table tables[2] = {{0}};
    if (in_adventure) tables[0] = table_of(PTR(data, "_adventureStageData"));
    tables[1] = table_of(PTR(data, "_stageData"));
    for (int t = 0; t < 2; t++)
        for (int i = 0; i < tables[t].count && i < 5000; i++) {
            char *entry = tables[t].entries + i * ENTRY;
            if (entry_hash(entry) >= 0 && entry_key(entry) == type) return list_of(entry_object(entry));
        }
    return (struct list){0};
}

// Endless mode: the game goes through the stage's minutes again after this many. Numbers that may be unset: is it set?, number.
static void put_rounds(struct text *out, void *mods) {
    int in_adventure;
    char *limit = MEMBER(mods, AUTO("TimeLimit")), *done = MEMBER(mods, AUTO("EndCycles"));
    if (!BOOL(config(&in_adventure), AUTO("SelectedReapers")) || !limit || !*limit || !done || !*done) return;
    float seconds = *(float *)(limit + 4), cycles = *(float *)(done + 4);
    if (seconds >= 60 && seconds < 6000000 && cycles >= 0 && cycles < 100000) put(out, ",\"cycle\":%d,\"cycles\":%d", (int)seconds / 60, (int)cycles);
    else reject("run: rounds of an endless run");
}

static enum result read_run(struct text *out) {
    static struct text last; // what a run that is over ended with
    void *game = core(), *player = hero();
    if (!game || !player) {
        put(out, "\"on\":false%s", last.s);
        return READ_OK;
    }
    last.n = 0;
    last.full = 0;
    last.s[0] = 0;
    void *stage = alive(PTR(game, "_stage"));
    if (stage) {
        int32_t type = INT(stage, "_stageType");
        put_number(&last, "stage", "run: stage", type, WEAPON_MAX);
        struct list rows = stage_rows(type);
        if (rows.count) put_quoted(&last, "name", "run: name of the stage", PTR(object_at(rows, 0), AUTO("stageName")));
        put_number(&last, "minute", "run: minute", INT(stage, "_currentMinute"), 100000);
        put_rounds(&last, PTR(stage, AUTO("StageMods")));
    }
    float seconds = FLOAT(game, AUTO("SurvivedSeconds"));
    if (isfinite(seconds) && seconds >= 0 && seconds < 6000000) put(&last, ",\"time\":%d", (int)seconds);
    else if (!missing) reject("run: time");
    float hp = FLOAT(player, "_currentHp");
    if (isfinite(hp) && hp >= 0 && hp < 1e7f) put(&last, ",\"hp\":%d", (int)ceilf(hp));
    put_number(&last, "level", "run: level", INT(player, "_level"), 1000000);
    int in_adventure;
    void *save = config(&in_adventure);
    if (save) {
        float gold = FLOAT(save, AUTO("RunCoins"));
        if (isfinite(gold) && gold >= 0 && gold < 2e9f) put(&last, ",\"gold\":%d", (int)gold);
        else if (!missing) reject("run: gold");
        put_number(&last, "kills", "run: kills", INT(save, AUTO("RunEnemies")), 2000000000);
    }
    put(out, "\"on\":true%s", last.s);
    return READ_OK;
}

static void put_held(struct text *out, const char *name, void *manager) {
    struct list held = list_of(PTR(manager, AUTO("ActiveEquipment")));
    const char *comma = "";
    put(out, "\"%s\":[", name);
    for (int i = 0; i < held.count && i < 100; i++) {
        void *one = alive(object_at(held, i));
        if (!one) continue;
        int32_t type = INT(one, "_equipmentType"), level = INT(one, AUTO("Level"));
        if (!weapon("build: item", type) || !sane("build: level", level, 0, 100000)) continue;
        put(out, "%s[%d,%d]", comma, type, level);
        comma = ",";
    }
    put(out, "]");
}
static void put_slots(struct text *out, const char *name, const char *what, char *base, char *bonus) {
    if (base && bonus) put_number(out, name, what, *(int32_t *)base + *(int32_t *)bonus, 100);
}

static enum result read_build(struct text *out) {
    void *player = hero();
    void *weapons = PTR(player, "_weaponsManager"), *passives = PTR(player, "_accessoriesManager");
    if (!weapons || !passives) return READ_LATER;
    put_held(out, "weapons", weapons);
    put(out, ",");
    put_held(out, "passives", passives);
    put_slots(out, "weaponSlots", "build: weapon slots", MEMBER(player, "_maxWeaponCount"), MEMBER(player, "_maxWeaponBonus"));
    put_slots(out, "passiveSlots", "build: passive slots", MEMBER(player, "_maxAccessoryCount"), MEMBER(player, "_maxAccessoryBonus"));
    return READ_OK;
}

// The Warhammer UI pools cards. Use Unity's active controls to exclude stale cards,
// then visit the module's cache in display order, independent of Unity's registration order.
static enum result read_offer(struct text *out) {
    static void *kind;
    void *cards[12] = {0}, *page = NULL;
    int n = 0;
    if (hero()) {
        if (!kind) {
            void *image = image_of("VampireSurvivors.Runtime");
            if (image) kind = il.class_from_name(image, "Wilson.UI", "WSLevelUpItemUI");
        }
        void *enabled = STATIC(selectable, "s_Selectables");
        int count = array_length(enabled);
        for (int i = 0; kind && i < count && i < 2048 && n < 12; i++) {
            void *obj = ((void **)array_data(enabled))[i];
            if (!obj || il.object_get_class(obj) != kind || !alive(obj)) continue;
            page = PTR(obj, "_page");
            cards[n++] = obj;
        }
    }
    void *module = PTR(page, "_LevelUpModule");
    void *cache = PTR(module, "itemUICache");
    int length = array_length(cache);
    void *view = PTR(page, AUTO("View"));
    if (!n || (view && INT(view, "m_visibility") == 1)) {
        put(out, "\"open\":false");
        return READ_OK;
    }
    const char *comma = "";
    put(out, "\"open\":true,\"cards\":[");
    // The bonus card may live outside itemUICache. The page keeps the
    // complete weapon IDs in display order, including that last choice.
    struct list offers = list_of(PTR(page, "_currentWeaponChoices"));
    int complete = offers.count >= n && offers.count <= 12;
    for (int i = 0; complete && i < offers.count; i++)
        complete = in(int_at(offers, i), 0, WEAPON_MAX);
    for (int i = 0; complete && i < n; i++) {
        int match = 0;
        if (!PTR(cards[i], "_data") || BOOL(cards[i], "_isLimitless")) { complete = 0; break; }
        for (int j = 0; j < offers.count; j++)
            if (int_at(offers, j) == INT(cards[i], "_type")) match = 1;
        complete = match;
    }
    if (complete) {
        for (int i = 0; i < offers.count; i++)
            put(out, "%s{\"kind\":\"gear\",\"id\":%d}", i ? "," : "", int_at(offers, i));
        put(out, "]");
        return READ_OK;
    }
    int ordered = length > 0 && length <= 32;
    int used[12] = {0};
    if (!ordered) length = 0;
    for (int i = 0; i < length + n; i++) {
        void *card = i < length ? ((void **)array_data(cache))[i] : cards[i - length];
        int j = 0;
        while (j < n && cards[j] != card) j++;
        if (j == n || used[j]) continue;
        used[j] = 1;
        void *item = PTR(card, "_itemData");
        if (BOOL(card, "_isLimitless")) {
            put(out, "%s{\"kind\":\"limit\"", comma);
        } else if (PTR(card, "_data")) {
            int32_t type = INT(card, "_type");
            if (!weapon("offer: item", type)) continue;
            put(out, "%s{\"kind\":\"gear\",\"id\":%d", comma, type);
        } else if (item) {
            put(out, "%s{\"kind\":\"item\"", comma);
            put_quoted(out, "name", "offer: name", PTR(item, AUTO("name")));
        } else continue; // not filled in yet
        put(out, "}");
        comma = ",";
    }
    put(out, "]");
    return READ_OK;
}

static void put_ids(struct text *out, const char *name, const char *what, struct list ids, int step) {
    const char *comma = "";
    put(out, "%s\"%s\":[", out->n ? "," : "", name);
    for (int i = 0; i < ids.count && i < 4000; i++) {
        int32_t id = int_at(ids, i * step);
        if (!weapon(what, id)) continue;
        put(out, "%s%d", comma, id);
        comma = ",";
    }
    put(out, "]");
}
// The game keeps these as a ring of nodes.
static void put_ring(struct text *out, const char *name, const char *what, void *ring) {
    if (!ring) return;
    void *node = PTR(ring, "head");
    int32_t count = INT(ring, "count");
    if (!sane(what, count, 0, 4000)) return;
    const char *comma = "";
    put(out, "%s\"%s\":[", out->n ? "," : "", name);
    for (int32_t i = 0; i < count && node; i++, node = PTR(node, "next")) {
        int32_t id = INT(node, "item");
        if (!weapon(what, id)) continue;
        put(out, "%s%d", comma, id);
        comma = ",";
    }
    put(out, "]");
}

// Do not infer availability from the weighted shortlist, which changes at each level.
static void *pool_ref(void *factory, const char *field) {
    if (!factory) return NULL;
    void *klass = il.object_get_class(factory);
    void *f = il.class_get_field_from_name(klass, field);
    if (!f) return NULL;
    char *start = (il.field_get_flags(f) & 16) ? il.class_get_static_field_data(klass) : factory;
    return start ? *(void **)(start + il.field_get_offset(f)) : NULL;
}

static enum result read_pool(struct text *out) {
    if (!hero()) return READ_LATER;
    void *factory = PTR(core(), "_levelUpFactory");
    put_ring(out, "primed", "pool: results a chest may give", pool_ref(factory, "_specialWeapons"));
    put_ring(out, "banished", "pool: banished", pool_ref(factory, "_banishedWeapons"));
    int in_adventure;
    void *collected = PTR(config(&in_adventure), AUTO("CollectedWeapons"));
    if (collected) put_ids(out, "collected", "pool: collected", list_of(collected), 1);
    return READ_OK;
}

static void put_item(struct text *out, int32_t id, struct list levels) {
    void *first = object_at(levels, 0);
    put(out, "{\"id\":%d,\"levels\":%d", id, levels.count);
    put_quoted(out, "name", "items: name", PTR(first, AUTO("name")));
    put_quoted(out, "texture", "items: sheet", PTR(first, AUTO("texture")));
    put_quoted(out, "art", "items: picture", PTR(first, AUTO("frameName")));
    if (BOOL(first, AUTO("isPowerUp"))) put(out, ",\"passive\":true");
    // Not readable counts as hidden: rather too little on the page than something the game keeps secret.
    char *hidden = MEMBER(first, AUTO("hidden")), *always = MEMBER(first, AUTO("alwaysHidden"));
    if (!hidden || *hidden || !always || *always) put(out, ",\"hidden\":true");
    if (BOOL(first, AUTO("isSpecialOnly"))) put(out, ",\"found\":true");
    for (int i = 0; i < levels.count; i++) {
        int32_t *into = (int32_t *)MEMBER(object_at(levels, i), AUTO("addEvolvedWeapon")); // is it set?, number
        if (into && *(uint8_t *)into && weapon("items: evolves into", into[1])) {
            put(out, ",\"into\":%d", into[1]);
            break;
        }
    }
    if (BOOL(first, AUTO("isEvolution"))) {
        struct list from = list_of(PTR(first, AUTO("evolvesFrom"))), req = list_of(PTR(first, AUTO("requires"))), max = list_of(PTR(first, AUTO("requiresMax")));
        put(out, ",\"evolved\":true");
        if (BOOL(first, AUTO("hasUniqueRequirements")) || INT(first, AUTO("rarity")) < 1 || !(from.count + req.count + max.count)) put(out, ",\"special\":true");
        if (from.count) put_ids(out, "from", "items: evolves from", from, 1);
        if (req.count) put_ids(out, "req", "items: needs", req, 1);
        if (max.count) put_ids(out, "max", "items: needs at the last level", max, 1);
    }
    put(out, "}");
}

static enum result read_items(struct text *out) {
    // The game makes this table when it first needs it; asking its getter would make it, so wait instead.
    struct table weapons = table_of(PTR(PTR(core(), "_dataManager"), "_weaponData"));
    if (!hero() || !weapons.count) return READ_LATER;
    const char *comma = "";
    put(out, "\"list\":[");
    for (int i = 0; i < weapons.count && i < 4000; i++) {
        char *entry = weapons.entries + i * ENTRY;
        if (entry_hash(entry) < 0) continue;
        struct list levels = list_of(entry_object(entry));
        if (!levels.count || !object_at(levels, 0) || !weapon("items: number", entry_key(entry)) || !sane("items: levels", levels.count, 1, 200)) continue;
        put(out, "%s", comma);
        put_item(out, entry_key(entry), levels);
        comma = ",";
    }
    put(out, "]");
    items_for = run_now;
    return READ_OK;
}

// These three stage lists contain persistent discoveries. Ordinary drops are not objectives.
// Save lists use the same enum types as their respective stage lists.
static void *lookup(struct table table, int id) {
    for (int i = 0; i < table.count && i < 8000; i++) {
        char *e = table.entries + i * ENTRY;
        if (entry_hash(e) >= 0 && entry_key(e) == id) return entry_object(e);
    }
    return NULL;
}
static int contains_id(struct list list, int id) {
    for (int i = 0; i < list.count; i++) if (int_at(list, i) == id) return 1;
    return 0;
}

static enum result read_map(struct text *out) {
    int adv;
    void *save = config(&adv), *data = PTR(core(), "_dataManager");
    struct list rows = stage_rows(stage_now);
    if (!hero() || !save || !data || !rows.count) return READ_LATER;
    void *base = object_at(rows, 0);
    void *targets[] = {PTR(base, AUTO("relics")), PTR(base, AUTO("rescues")), PTR(base, AUTO("paintPots"))};
    void *known[] = {PTR(save, AUTO("CollectedItems")), PTR(save, AUTO("UnlockedCharacters")), PTR(save, AUTO("CollectedPaintPots"))};
    void *db[] = {PTR(data, AUTO("AllItems")), PTR(data, "_characterData"), PTR(data, AUTO("AllPaintPots"))};
    const char *labels[] = {"Relic", "Rescue", "Paint"};
    if (missing) return READ_LATER;
    int total = 0, left = 0;
    put(out, "\"stage\":%d,\"missing\":[", stage_now);
    for (int kind = 0; kind < 3; kind++) {
        struct list todo = list_of(targets[kind]), found = list_of(known[kind]);
        if (!todo.count) continue;
        if (!known[kind] || todo.count > 100 || found.count > 16000) return READ_LATER;
        total += todo.count;
        for (int i = 0; i < todo.count; i++) {
            int id = int_at(todo, i);
            if (contains_id(found, id)) continue;
            void *entry = lookup(table_of(db[kind]), id);
            void *name = NULL;
            put(out, "%s{\"kind\":\"%s\",\"id\":%d", left++ ? "," : "", labels[kind], id);
            if (kind == 0) {
                name = PTR(entry, AUTO("name"));
                put_quoted(out, "texture", "map sheet", PTR(entry, AUTO("texture")));
                put_quoted(out, "art", "map frame", PTR(entry, AUTO("frameName")));
            } else if (kind == 1) {
                struct list levels = list_of(entry);
                if (levels.count) name = PTR(object_at(levels, 0), AUTO("charName"));
            } else name = PTR(entry, AUTO("name"));
            put_quoted(out, "name", "map name", name);
            put(out, "}");
        }
    }
    put(out, "],\"total\":%d", total);
    return READ_OK;
}

#define PRIZE_EVOLUTION 6

static enum result read_chests(struct text *out) {
    void *stage = alive(PTR(core(), "_stage"));
    if (!hero() || !stage) return READ_LATER;
    int32_t type = INT(stage, "_stageType");
    struct list rows = stage_rows(type);
    if (!rows.count || !sane("chests: stage", type, 0, WEAPON_MAX)) return READ_LATER;
    const char *comma = "";
    put(out, "\"stage\":%d,\"minutes\":[", type);
    for (int i = 0; i < rows.count && i < 200; i++) {
        void *row = object_at(rows, i);
        if (!row) continue;
        int32_t minute = INT(row, AUTO("minute"));
        if (!sane("chests: minute", minute, 0, 10000)) continue;
        put(out, "%s{\"at\":%d", comma, minute);
        comma = ",";
        struct list bosses = list_of(PTR(row, AUTO("bosses")));
        int named = 0;
        for (int j = 0; j < bosses.count && j < 100; j++) named += *(uint8_t *)(bosses.data + j * 8) != 0; // is it set?, which
        if (named) put(out, ",\"bosses\":%d", named);
        void *chest = PTR(row, AUTO("treasure"));
        if (named && chest) {
            struct list prizes = list_of(PTR(chest, AUTO("prizeTypes")));
            int evolves = 0;
            for (int j = 0; j < prizes.count && j < 100; j++) evolves |= *(uint8_t *)(prizes.data + j * 8) && int_at(prizes, j * 2 + 1) == PRIZE_EVOLUTION;
            put(out, ",\"evolves\":%s", evolves ? "true" : "false");
            // Chances for five, three and one item. The last one decides whether there is a chest at all.
            struct list chances = list_of(PTR(chest, AUTO("chances")));
            float chance = chances.count > 2 ? ((float *)chances.data)[2] : -1;
            if (chance >= 0 && chance < 1000000) put(out, ",\"chance\":%d", (int)chance);
        }
        struct list events = list_of(PTR(row, AUTO("events")));
        const char *inner = "";
        for (int j = 0; j < events.count && j < 20; j++) {
            void *kind = PTR(object_at(events, j), AUTO("eventType"));
            if (!kind || !in(il.string_length(kind), 1, 64)) continue;
            put(out, "%s\"", *inner ? "," : ",\"events\":[");
            inner = "]";
            put_string(out, kind);
            put(out, "\"");
        }
        put(out, "%s", inner);
        if (*inner) {
            put(out, ",\"delays\":[");
            const char *sep = "";
            for (int j = 0; j < events.count && j < 20; j++) {
                void *e = object_at(events, j), *kind = PTR(e, AUTO("eventType"));
                if (!kind || !in(il.string_length(kind), 1, 64)) continue;
                float delay = FLOAT(e, AUTO("delay"));
                put(out, "%s%d", sep, delay >= 0 && delay < 60000 ? (int)(delay / 1000) : 0);
                sep = ",";
            }
            put(out, "]");
        }
        if (*inner) {
            put(out, ",\"enemies\":[");
            const char *sep = "";
            for (int j = 0; j < events.count && j < 20; j++) {
                void *e = object_at(events, j), *kind = PTR(e, AUTO("eventType"));
                if (!kind || !in(il.string_length(kind), 1, 64)) continue;
                void *enemy = PTR(e, AUTO("moreY"));
                put(out, "%s\"", sep);
                if (enemy && il.object_get_class(enemy) == il.object_get_class(kind) && in(il.string_length(enemy),1,100))
                    put_string(out, enemy);
                put(out, "\"");
                sep = ",";
            }
            put(out, "]");
        }
        put(out, "}");
    }
    put(out, "]");
    chests_for = run_now;
    chests_stage = type;
    return READ_OK;
}

enum result reader_read(enum topic topic, struct text *out) {
    static enum result (*const readers[TOPICS])(struct text *) = {read_run, read_build, read_offer, read_pool, read_items, read_chests, read_map};
    out->n = 0;
    out->s[0] = 0;
    out->full = 0;
    missing = NULL;
    enum result result = readers[topic](out);
    if (out->full) {
        reject("a whole topic: too long to send");
        return READ_LATER;
    }
    // Part of a topic can be missing for good and the rest still be right: the page shows what it gets.
    return result == READ_LATER && missing ? READ_NEVER : result;
}
