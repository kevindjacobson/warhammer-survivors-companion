#include "bridge.h"

static struct klass character = {"Character", {{AUTO("charName"), 0x10}, {AUTO("surname"), 0x18}}, NULL};
static struct klass relic = {"Relic", {{AUTO("name"), 0x10}, {AUTO("texture"), 0x18}, {AUTO("frameName"), 0x20}}, NULL};
static void *game, *hero, *weapons, *passives, *arena, *save, *page, *view;
static int ranks[5], cards[4], picks;

enum profile_flag {
    HAS_RELIC = 1, RESCUED_FIRST = 2, RESCUED_SECOND = 4,
    HAS_PAINT = 8, EVOLVED_FIRST = 16, EVOLVED_SECOND = 32,
};

static void collection(const char *field, unsigned mask, int first, int second, int id) {
    int ids[2], n = 0;
    if (mask & first) ids[n++] = id;
    if (mask & second) ids[n++] = id + 1;
    set(save, field_offset(field_named(&Save, field)), list(n, ids, sizeof(int)));
}

static void campaign(int aos, unsigned mask) {
    GM.statics = calloc(1, 64);
    Selectable.statics = calloc(1, 64);
    Factory.statics = make(&Factory);
    game = make(&Manager), hero = make(&Hero), arena = make(&Stage), save = make(&Save);
    weapons = make(&Equipped), passives = make(&Equipped);
    void *options = make(&Options), *data = make(&Data);
    set(game, 0x90, options);
    set(game, 0xB8, arena);
    set(game, 0x108, data);
    set(game, 0x340, OBJECTS(hero));
    set(game, 0x3E8, make(&Factory));
    set(options, 0x58, save);
    collection(AUTO("CollectedItems"), mask, HAS_RELIC, 0, 20);
    collection(AUTO("UnlockedCharacters"), mask, RESCUED_FIRST, RESCUED_SECOND, 30);
    collection(AUTO("CollectedPaintPots"), mask, HAS_PAINT, 0, 40);
    collection(AUTO("CollectedWeapons"), mask, EVOLVED_FIRST, EVOLVED_SECOND, 5);
    set(hero, 0xC0, weapons);
    set(hero, 0xC8, passives);
    num(hero, 0x2F4, 6);
    num(hero, 0x2F8, 6);
    *(float *)((char *)hero + 0x268) = 100;
    set(Factory.statics, 0x10, ring(0, NULL));
    set(Factory.statics, 0x18, ring(0, NULL));

    struct table gear = table(), stages = table(), rescues = table(), paints = table(), relics = table();
    const char *names[] = {"Chainsword", "Tape Measure", "Boltgun", "Dice Cube", "Eviscerator Chainsword", "Heavy Bolter"};
    const char *axes[] = {"Tempest Axes", "Sabaton", "Brace of Pistols", "Bandolier", "Whirlwind Axes", "Duelling Pistols"};
    const char *art[] = {"W_Chainsword", "Passive_Range", "W_Boltgun", "Passive_Attacks", "W_EvisceratorChainsword", "W_HeavyBolter"};
    const char *sigmar[] = {"W_TempestAxes", "Passive_Move", "W_BraceOfPistols", "Passive_Reload", "W_WhirlwindAxes", "W_DuelingPistols"};
    for (int i = 0; i < 6; i++) {
        int passive = i == 1 || i == 3;
        int levels = i >= 4 ? 1 : !passive ? 8 : i == 3 && !aos ? 2 : 5;
        void *w = weapon(&gear, i + 1, (aos ? axes : names)[i], (aos ? sigmar : art)[i], levels, i == 0 ? 5 : i == 2 ? 6 : 0);
        set(w, 0x38, text(passive ? "WS_Items" : aos ? "AOS_Items" : "40K_Items"));
        if (passive) yes(w, 0x101);
        if (i >= 4) {
            yes(w, 0x60);
            set(w, 0x68, NUMBERS(i == 4 ? 1 : 3));
            set(w, 0x70, NUMBERS(i == 4 ? 2 : 4));
        }
    }
    set(data, 0x38, gear.object);
    int stage_id = aos ? 22 : 11;
    num(arena, 0x40, stage_id);
    void *first = minute(0, NULL, NULL, 0, NULL);
    set(first, 0x20, text(aos ? "The Great Parch" : "WS_40K_IMPERIAL_BASTION"));
    if (!aos) {
        set(first, 0x30, NUMBERS(20));
        void *r = make(&relic);
        set(r, 0x10, text("Astropathic Relay - Imperial Bastion"));
        set(r, 0x18, text("40K_Items"));
        set(r, 0x20, text("Relic_AstropathicRelay_ImperialBastion.png"));
        entry(&relics, 1, 20, r);
    }
    set(first, 0x38, NUMBERS(30, 31));
    set(first, 0x40, NUMBERS(40));
    void *a = make(&character), *b = make(&character), *paint = make(&Item);
    set(a, 0x10, text(aos ? "Hanniver" : "Trooper"));
    set(b, 0x10, text(aos ? "Armand" : "Legend"));
    set(a, 0x18, text(aos ? "Toll" : "Kozlowski"));
    set(b, 0x18, text(aos ? "Callis" : "Of Catachan"));
    set(paint, 0x10, text(aos ? "Leadbelcher" : "Abaddon Black"));
    entry(&rescues, 1, 30, OBJECTS(a));
    entry(&rescues, 1, 31, OBJECTS(b));
    entry(&paints, 1, 40, paint);
    set(data, 0x48, relics.object);
    set(data, 0x50, paints.object);
    set(data, 0x58, rescues.object);

    const int great_parch[] = {1, -3, -6, 7, 10, -13, 15, 17, 18, 20, 21, 23, -25};
    const int bastion[] = {1, -3, -4, -6, -8, 10, -11, 13, 15, -16, 18, 19, 21, 23, -25};
    const int *times = aos ? great_parch : bastion;
    int n = (aos ? sizeof great_parch : sizeof bastion) / sizeof(int);
    void *minutes[16] = {first};
    for (int i = 0; i < n; i++)
        minutes[i+1] = minute(abs(times[i]), PAIRS({1, 50}), PAIRS({1, times[i] > 0 ? 6 : 4}), 100, NULL);
    entry(&stages, 1, stage_id, list(n + 1, minutes, sizeof(void *)));
    set(data, 0x30, stages.object);
    page = make(&Page), view = make(&View);
    set(page, 0x70, view);
    set(page, 0x238, make(&Module));
    num(view, 0xF4, 1);
}

static void equip(void) {
    void *w[2], *p[2];
    int nw = 0, np = 0;
    for (int i = 1; i <= 4; i++) if (ranks[i]) {
        if (i % 2) w[nw++] = held(i, ranks[i]);
        else p[np++] = held(i, ranks[i]);
    }
    set(weapons, 0x28, list(nw, w, sizeof(void *)));
    set(passives, 0x28, list(np, p, sizeof(void *)));
    num(hero, 0x264, 1 + picks);
}

static void advance(int seconds) {
    *(float *)((char *)game + 0x4C8) = seconds;
    num(arena, 0x44, seconds / 60);
    *(float *)((char *)save + 0x98) = seconds / 3;
    num(save, 0xA4, seconds * 2);
}

static int step(const char *input) {
    int arg;
    if (!strcmp(input, "menu") || !strcmp(input, "end")) set(GM.statics, 0, NULL);
    else if (!strcmp(input, "start")) {
        set(GM.statics, 0, game);
        num(view, 0xF4, 1);
        picks = 0;
        memset(ranks, 0, sizeof ranks);
        ranks[1] = 1;
        advance(0);
        equip();
    } else if (sscanf(input, "time %d", &arg) == 1 && arg >= 0 && arg < 3600) advance(arg);
    else if (sscanf(input, "offer %d %d %d %d", &cards[0], &cards[1], &cards[2], &cards[3]) == 4) {
        void *controls[3];
        for (int i = 0; i < 4; i++) {
            if (cards[i] < 1 || cards[i] > 4) return 0;
            if (i == 3) break;
            controls[i] = make(&Card);
            set(controls[i], 0x40, page);
            set(controls[i], 0xF0, make(&Weapon));
            num(controls[i], 0x100, cards[i]);
        }
        void *enabled = list(3, controls, sizeof(void *));
        set(Selectable.statics, 8, *(void **)((char *)enabled + 0x10));
        set(page, 0x248, list(4, cards, sizeof(int)));
        num(view, 0xF4, 0);
    } else if (sscanf(input, "pick %d", &arg) == 1 && arg >= 1 && arg <= 4 && !*(int *)((char *)view + 0xF4)) {
        ranks[cards[arg - 1]]++;
        picks++;
        equip();
        num(view, 0xF4, 1);
    } else if (strcmp(input, "pause")) return 0;
    return 1;
}

int main(int argc, char **argv) {
    if (argc != 3) return 2;
    situation = argv[1];
    campaign(is("aos"), (unsigned)atoi(argv[2]));
    reader_start(&functions);
    InitializeCriticalSection(&lock);
    InitializeCriticalSection(&log_lock);
    strcpy(session, "fixture");
    watching = 1;
    unsigned sent[TOPICS] = {0}, hello = 0;
    char input[80];
    while (fgets(input, sizeof input, stdin)) {
        input[strcspn(input, "\n")] = 0;
        if (!step(input)) return 3;
        printf("# %s\n", input);
        tick(NULL, 0, 1, 0);
        if (hello != hello_version) send_hello(1), hello = hello_version;
        for (int t = 0; t < TOPICS; t++)
            if (sent[t] != latest[t].version)
                send_topic(1, topic_names[t], latest[t].body), sent[t] = latest[t].version;
        if (!strcmp(input, "pause")) send_topic(1, "beat", "");
    }
    return stopped || !timer;
}
