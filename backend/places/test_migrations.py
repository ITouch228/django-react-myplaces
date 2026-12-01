from decimal import Decimal
from uuid import UUID

from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase

from .models import Check, CheckItem, Collection, Place


class SyncCompatibilityMigrationTests(TransactionTestCase):
    def test_existing_history_keeps_ids_prices_and_owner_collections(self):
        old_target = ("places", "0004_checkitem_quantity")
        new_target = ("places", "0005_sync_data_compatibility")
        executor = MigrationExecutor(connection)
        self.addCleanup(self.restore_schema)
        executor.migrate([old_target])
        old_apps = executor.loader.project_state([old_target]).apps
        old_user = old_apps.get_model("auth", "User")
        old_place = old_apps.get_model("places", "Place")
        old_check = old_apps.get_model("places", "Check")
        old_item = old_apps.get_model("places", "CheckItem")

        owner = old_user.objects.create(username="owner")
        neighbor = old_user.objects.create(username="neighbor")
        place_ids = [
            old_place.objects.create(user=user, name=name, latitude=55, longitude=37).pk
            for user, name in [(owner, "Кафе"), (owner, "Ресторан"), (neighbor, "Бар")]
        ]
        check_ids = [old_check.objects.create(user=owner, place_id=place_ids[0]).pk for _ in range(2)]
        item_id = old_item.objects.create(
            check_ref_id=check_ids[0], item_name="Чай", price=Decimal("19.90"), quantity=3, rating=5
        ).pk

        MigrationExecutor(connection).migrate([new_target])

        places = [Place.objects.get(pk=place_id) for place_id in place_ids]
        checks = [Check.objects.get(pk=check_id) for check_id in check_ids]
        self.assertEqual(len({place.sync_id for place in places}), 3)
        self.assertEqual(len({check.sync_id for check in checks}), 2)
        for record in [*places, *checks]:
            self.assertIsInstance(record.sync_id, UUID)
            self.assertEqual(record.sync_version, 1)
        self.assertEqual(Collection.objects.filter(is_personal=True).count(), 2)
        self.assertEqual([place.collection.owner_id for place in places], [owner.pk, owner.pk, neighbor.pk])
        self.assertEqual(places[0].collection_id, places[1].collection_id)
        self.assertEqual(checks[0].user_id, owner.pk)
        self.assertEqual(checks[0].place_id, place_ids[0])
        item = CheckItem.objects.get(pk=item_id)
        self.assertEqual(item.check_ref_id, check_ids[0])
        self.assertEqual(item.quantity, 3)
        self.assertEqual(item.rating, 5)
        self.assertEqual(item.line_total, Decimal("59.70"))

        new_place = Place.objects.create(user_id=owner.pk, name="Бистро", latitude=55, longitude=37)
        self.assertEqual(new_place.collection_id, places[0].collection_id)

    @staticmethod
    def restore_schema():
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())
