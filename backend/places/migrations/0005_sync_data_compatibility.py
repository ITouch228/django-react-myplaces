import uuid

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


def populate_sync_fields(apps, schema_editor):
    alias = schema_editor.connection.alias
    Place = apps.get_model("places", "Place")
    Check = apps.get_model("places", "Check")
    Collection = apps.get_model("places", "Collection")
    places = Place.objects.using(alias)
    owners = places.order_by("user_id").values_list("user_id", flat=True).distinct()

    for owner_id in owners.iterator():
        collection = Collection.objects.using(alias).create(owner_id=owner_id, name="Мои места", is_personal=True)
        places.filter(user_id=owner_id).update(collection_id=collection.pk)

    for model in (Place, Check):
        records = model.objects.using(alias)
        while batch := list(records.filter(sync_id__isnull=True).order_by("pk")[:500]):
            for record in batch:
                record.sync_id = uuid.uuid4()
            records.bulk_update(batch, ["sync_id"])


class Migration(migrations.Migration):
    dependencies = [
        ("places", "0004_checkitem_quantity"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="Collection",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=200)),
                ("is_personal", models.BooleanField(default=False)),
                (
                    "owner",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="place_collections",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "constraints": [
                    models.UniqueConstraint(
                        condition=models.Q(is_personal=True), fields=["owner"], name="one_personal_collection"
                    )
                ]
            },
        ),
        migrations.AddField(
            model_name="place",
            name="collection",
            field=models.ForeignKey(
                null=True, on_delete=django.db.models.deletion.CASCADE, related_name="places", to="places.collection"
            ),
        ),
        migrations.AddField(model_name="place", name="sync_id", field=models.UUIDField(editable=False, null=True)),
        migrations.AddField(model_name="check", name="sync_id", field=models.UUIDField(editable=False, null=True)),
        migrations.AddField(
            model_name="place",
            name="sync_version",
            field=models.PositiveBigIntegerField(default=1, editable=False),
        ),
        migrations.AddField(
            model_name="check",
            name="sync_version",
            field=models.PositiveBigIntegerField(default=1, editable=False),
        ),
        migrations.RunPython(populate_sync_fields, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="place",
            name="collection",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE, related_name="places", to="places.collection"
            ),
        ),
        migrations.AlterField(
            model_name="place",
            name="sync_id",
            field=models.UUIDField(default=uuid.uuid4, editable=False, unique=True),
        ),
        migrations.AlterField(
            model_name="check",
            name="sync_id",
            field=models.UUIDField(default=uuid.uuid4, editable=False, unique=True),
        ),
    ]
