from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('projects', '0011_evaluationcase_optional_answer'),
    ]

    operations = [
        migrations.AddField(
            model_name='chatmessage',
            name='context_quality',
            field=models.CharField(blank=True, max_length=10, null=True),
        ),
    ]
