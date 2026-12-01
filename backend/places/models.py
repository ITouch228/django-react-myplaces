from decimal import Decimal
from uuid import uuid4

from django.contrib.auth.models import User
from django.db import models, router
from django.db.models import QuerySet
from django.utils import timezone


class Collection(models.Model):
    owner: models.ForeignKey = models.ForeignKey(User, on_delete=models.CASCADE, related_name="place_collections")
    name: models.CharField = models.CharField(max_length=200)
    is_personal: models.BooleanField = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["owner"], condition=models.Q(is_personal=True), name="one_personal_collection"
            )
        ]

    def __str__(self) -> str:
        return self.name


class Place(models.Model):
    class Category(models.TextChoices):
        CAFE = "cafe", "Кафе"
        RESTAURANT = "restaurant", "Ресторан"
        BAR = "bar", "Бар"
        BAKERY = "bakery", "Пекарня"
        OTHER = "other", "Другое"

    class VisitStatus(models.TextChoices):
        WANT = "want", "Хочу посетить"
        VISITED = "visited", "Посещено"

    sync_id: models.UUIDField = models.UUIDField(default=uuid4, unique=True, editable=False)
    sync_version: models.PositiveBigIntegerField = models.PositiveBigIntegerField(default=1, editable=False)
    collection: models.ForeignKey = models.ForeignKey(Collection, on_delete=models.CASCADE, related_name="places")
    category: models.CharField = models.CharField(max_length=20, choices=Category.choices, default=Category.OTHER)
    visit_status: models.CharField = models.CharField(
        max_length=10, choices=VisitStatus.choices, default=VisitStatus.VISITED
    )
    is_favorite: models.BooleanField = models.BooleanField(default=False)
    name: models.CharField = models.CharField(max_length=200)
    address: models.TextField = models.TextField(blank=True)
    latitude: models.FloatField = models.FloatField()
    longitude: models.FloatField = models.FloatField()
    created_at: models.DateTimeField = models.DateTimeField(auto_now_add=True)
    user: models.ForeignKey = models.ForeignKey(User, on_delete=models.CASCADE, related_name="places")
    checks: "QuerySet[Check]"

    def save(self, *args, **kwargs):
        if self._state.adding and self.collection_id is None:
            database = kwargs.get("using") or router.db_for_write(type(self), instance=self)
            self.collection, _ = Collection.objects.using(database).get_or_create(
                owner_id=self.user_id, is_personal=True, defaults={"name": "Мои места"}
            )
        return super().save(*args, **kwargs)

    @property
    def avg_rating(self):
        from django.db.models import Avg

        if hasattr(self, "_avg_rating"):
            avg = self._avg_rating
        else:
            avg = CheckItem.objects.filter(check_ref__place=self).aggregate(Avg("rating"))["rating__avg"]
        return round(avg, 1) if avg is not None else None

    @property
    def avg_price(self):
        from django.db.models import Avg

        if hasattr(self, "_avg_price"):
            avg = self._avg_price
        else:
            avg = CheckItem.objects.filter(check_ref__place=self).aggregate(Avg("price"))["price__avg"]
        return round(avg, 2) if avg is not None else None

    @property
    def total_checks(self) -> int:
        return self._total_checks if hasattr(self, "_total_checks") else self.checks.count()

    def __str__(self) -> str:
        return self.name


class Check(models.Model):
    sync_id: models.UUIDField = models.UUIDField(default=uuid4, unique=True, editable=False)
    sync_version: models.PositiveBigIntegerField = models.PositiveBigIntegerField(default=1, editable=False)
    place: models.ForeignKey = models.ForeignKey(Place, on_delete=models.CASCADE, related_name="checks")
    user: models.ForeignKey = models.ForeignKey(User, on_delete=models.CASCADE, related_name="checks")
    visited_at: models.DateField = models.DateField(default=timezone.now)
    created_at: models.DateTimeField = models.DateTimeField(auto_now_add=True)
    comment: models.TextField = models.TextField(blank=True)
    items: "QuerySet[CheckItem]"

    @property
    def total(self) -> Decimal:
        return sum((item.line_total for item in self.items.all()), Decimal("0.00"))

    @property
    def avg_rating(self) -> float | None:
        from django.db.models import Avg

        if "items" in getattr(self, "_prefetched_objects_cache", {}):
            ratings = [item.rating for item in self.items.all() if item.rating is not None]
            return round(sum(ratings) / len(ratings), 1) if ratings else None

        avg = self.items.aggregate(Avg("rating"))["rating__avg"]
        return round(avg, 1) if avg else None

    def __str__(self) -> str:
        return f"Check #{self.id} - {self.place.name} ({self.visited_at})"  # type: ignore[attr-defined]


class CheckItem(models.Model):
    check_ref: models.ForeignKey = models.ForeignKey(Check, on_delete=models.CASCADE, related_name="items")
    item_name: models.CharField = models.CharField(max_length=200)
    price: models.DecimalField = models.DecimalField(max_digits=10, decimal_places=2)
    quantity: models.PositiveIntegerField = models.PositiveIntegerField(default=1)
    rating: models.PositiveSmallIntegerField = models.PositiveSmallIntegerField(
        choices=[(i, i) for i in range(1, 6)], blank=True, null=True
    )

    @property
    def line_total(self) -> Decimal:
        return self.price * self.quantity

    def __str__(self):
        if self.quantity == 1:
            return f"{self.item_name} ({self.price:.2f} ₽)"
        return f"{self.item_name} ({self.price:.2f} ₽ × {self.quantity})"
