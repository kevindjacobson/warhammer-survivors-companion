// The real main.c with a reader that crashes when told to. Prints every message the page would get.
//   main-harness <what crashes: "stage" or a topic> <from which tick>
#include "bridge.h"

const char *const topic_names[TOPICS] = {"run", "build", "offer", "pool", "items", "chests", "map"};
static const char *breaks;
static int round_, from;
#define ROUNDS 24

void reader_start(const struct il2cpp *functions) { (void)functions; }
const char *reader_missing(void) { return NULL; }
const char *reader_rejected(void) { return NULL; }
static int replay(void) { return !strcmp(breaks, "replay"); }
static int menu(void) { return round_ >= 5 && round_ < 9; }
int reader_due(enum topic topic, int turn, int has_body) {
    if (replay()) return topic == RUN || !menu();
    return topic < ITEMS || (turn == 1 && !has_body);
}
int reader_stage(void) {
    if (replay()) return menu() ? 3 : 4;
    if (round_ >= from && !strcmp(breaks, "stage")) longjmp(crash, 1);
    return 4;
}
enum result reader_read(enum topic topic, struct text *out) {
    if (round_ >= from && !strcmp(breaks, topic_names[topic])) longjmp(crash, 1);
    out->n = 0, out->full = 0;
    if (replay()) {
        if (topic == RUN) put(out, "\"on\":%s", menu() ? "false" : "true");
        else put(out, "\"fixture\":true");
        return READ_OK;
    }
    if (topic == RUN) put(out, "\"on\":true,\"time\":%d", round_);
    if (topic == BUILD) put(out, "\"weapons\":[[3,%d]],\"passives\":[]", round_);
    if (topic == OFFER) put(out, "\"open\":false");
    if (topic == POOL) put(out, "\"primed\":[%d]", round_);
    if (topic == ITEMS) put(out, "\"list\":[]");
    if (topic == CHESTS) put(out, "\"stage\":1,\"minutes\":[]");
    return READ_OK;
}
void put(struct text *t, const char *format, ...) {
    va_list args;
    va_start(args, format);
    t->n += (size_t)vsnprintf(t->s + t->n, TEXT_MAX - t->n, format, args);
    va_end(args);
}
int main(int argc, char **argv) {
    breaks = argc > 1 ? argv[1] : "";
    from = argc > 2 ? atoi(argv[2]) : 0;
    InitializeCriticalSection(&lock);
    InitializeCriticalSection(&log_lock);
    strcpy(session, "s");
    write_early(0);
    if (flushed_locked) return 2;
    watching = 1;
    unsigned sent[TOPICS] = {0};
    for (round_ = 0; round_ < ROUNDS && timer; round_++) {
        tick(NULL, 0, 1, 0);
        for (int t = 0; t < TOPICS; t++)
            if (latest[t].version != sent[t]) send_topic(1, topic_names[t], latest[t].body), sent[t] = latest[t].version;
    }
    send_hello(1);
    printf("{\"rounds\":%d,\"beats\":%s}\n", round_, stopped ? "false" : "true");
    return 0;
}
