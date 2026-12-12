"""Use a fresh Kafka topic with three partitions and a durable SQLite sink."""

import argparse
import json
import time
import uuid
from contextlib import closing
from pathlib import Path

from confluent_kafka import Consumer, Producer, TopicPartition
from confluent_kafka.admin import AdminClient, NewTopic

from checkout_stream import database, deliveries, evaluate, ingest


def publish(brokers, topic, events):
    admin = AdminClient({"bootstrap.servers": brokers})
    admin.create_topics([NewTopic(topic, 3, 1)])[topic].result(timeout=20)
    producer = Producer(
        {
            "bootstrap.servers": brokers,
            "enable.idempotence": True,
            "message.timeout.ms": 20000,
        }
    )
    failures = []

    def delivered(error, message):
        if error:
            failures.append(str(error))

    for e in events:
        producer.produce(topic, key=e["id"], value=json.dumps(e), on_delivery=delivered)
        producer.poll(0)
    if producer.flush(30) or failures:
        raise RuntimeError(f"Kafka delivery incomplete: {failures[:1]}")


def consume(brokers, topic, group, db, count, crash_after_sink=False):
    consumer = Consumer(
        {
            "bootstrap.servers": brokers,
            "group.id": group,
            "auto.offset.reset": "earliest",
            "enable.auto.commit": False,
            "enable.auto.offset.store": False,
        }
    )
    deadline = time.monotonic() + 60
    processed = 0
    try:
        consumer.subscribe([topic])
        while processed < count:
            if time.monotonic() >= deadline:
                raise TimeoutError(f"Received {processed}/{count} records")
            batch = consumer.consume(min(400, count - processed), timeout=1)
            if not batch:
                continue
            for message in batch:
                if message.error():
                    raise RuntimeError(message.error())
            ingest(db, (json.loads(m.value()) for m in batch))
            if crash_after_sink:
                return len(batch)
            positions = {}
            for m in batch:
                positions[m.partition()] = max(
                    positions.get(m.partition(), 0), m.offset() + 1
                )
            offsets = [TopicPartition(topic, p, off) for p, off in positions.items()]
            committed = consumer.commit(offsets=offsets, asynchronous=False)
            if any(p.error for p in committed):
                raise RuntimeError(f"Offset commit failed: {committed}")
            processed += len(batch)
    finally:
        consumer.close()
    return processed


def run(brokers, directory):
    topic = "checkout-demo-" + uuid.uuid4().hex[:12]
    events = deliveries()
    directory.mkdir(parents=True, exist_ok=True)
    publish(brokers, topic, events)
    with closing(database(directory / (topic + ".sqlite"))) as db:
        before = consume(brokers, topic, topic, db, len(events), crash_after_sink=True)
        recovered = consume(brokers, topic, topic, db, len(events))
        result = evaluate(db)
        expected = len({e["id"] for e in events})
        if result["unique_events"] != expected:
            raise AssertionError("Unique count disagrees with generated events")
        return {
            "topic": topic,
            "partitions": 3,
            "persisted_before_interruption": before,
            "records_read_after_restart": recovered,
            **result,
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--broker", default="localhost:9092")
    parser.add_argument("--output", type=Path, default=Path("runs"))
    args = parser.parse_args()
    print(json.dumps(run(args.broker, args.output), indent=2))
