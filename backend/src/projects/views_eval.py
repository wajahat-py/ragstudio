"""
Evaluation views — appended to the projects views.

Endpoints:
  GET  /api/projects/<pk>/eval-sets/                              list sets
  POST /api/projects/<pk>/eval-sets/                              create set
  GET  /api/projects/<pk>/eval-sets/<sid>/                        set detail
  PATCH/DELETE /api/projects/<pk>/eval-sets/<sid>/                update/delete set

  GET  /api/projects/<pk>/eval-sets/<sid>/cases/                  list cases
  POST /api/projects/<pk>/eval-sets/<sid>/cases/                  create case(s)
  PATCH/DELETE /api/projects/<pk>/eval-sets/<sid>/cases/<cid>/    update/delete case

  GET  /api/projects/<pk>/eval-sets/<sid>/runs/                   list runs
  POST /api/projects/<pk>/eval-sets/<sid>/runs/                   trigger run
  GET  /api/projects/<pk>/eval-sets/<sid>/runs/<rid>/             run detail
"""

from __future__ import annotations

from django.db.models import Count, Prefetch
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from workspaces.mixins import WorkspaceScopedMixin

from .models import EvaluationCase, EvaluationRun, EvaluationSet, Project
from .serializers import (
    EvaluationCaseSerializer,
    EvaluationRunListSerializer,
    EvaluationRunSerializer,
    EvaluationSetSerializer,
)
from .views import _can_edit, _get_project


def _get_eval_set(project: Project, sid: int) -> EvaluationSet | None:
    try:
        return project.eval_sets.get(pk=sid)
    except EvaluationSet.DoesNotExist:
        return None


# ── Evaluation Sets ───────────────────────────────────────────────────────────

class EvaluationSetListView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        sets = (
            project.eval_sets
            .select_related('created_by')
            .annotate(_case_count=Count('cases', distinct=True))
            .prefetch_related(
                Prefetch(
                    'runs',
                    queryset=EvaluationRun.objects.filter(status='completed').order_by('-started_at'),
                )
            )
        )
        return Response(EvaluationSetSerializer(sets, many=True).data)

    def post(self, request, pk):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'Insufficient permissions.'}, status=403)

        name = (request.data.get('name') or '').strip()
        if not name:
            return Response({'detail': 'name is required.'}, status=400)
        if len(name) > 200:
            return Response({'detail': 'name is too long (max 200 chars).'}, status=400)

        ev_set = EvaluationSet.objects.create(
            project=project,
            name=name,
            description=(request.data.get('description') or '').strip(),
            created_by=request.user,
        )
        return Response(EvaluationSetSerializer(ev_set).data, status=201)


class EvaluationSetDetailView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk, sid):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        ev_set = _get_eval_set(project, sid)
        if not ev_set:
            return Response({'detail': 'Evaluation set not found.'}, status=404)
        return Response(EvaluationSetSerializer(ev_set).data)

    def patch(self, request, pk, sid):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'Insufficient permissions.'}, status=403)
        ev_set = _get_eval_set(project, sid)
        if not ev_set:
            return Response({'detail': 'Evaluation set not found.'}, status=404)

        if 'name' in request.data:
            name = (request.data['name'] or '').strip()
            if not name:
                return Response({'detail': 'name cannot be blank.'}, status=400)
            ev_set.name = name
        if 'description' in request.data:
            ev_set.description = (request.data.get('description') or '').strip()
        ev_set.save()
        return Response(EvaluationSetSerializer(ev_set).data)

    def delete(self, request, pk, sid):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'Insufficient permissions.'}, status=403)
        ev_set = _get_eval_set(project, sid)
        if not ev_set:
            return Response({'detail': 'Evaluation set not found.'}, status=404)
        ev_set.delete()
        return Response(status=204)


# ── Evaluation Cases ──────────────────────────────────────────────────────────

class EvaluationCaseListView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk, sid):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        ev_set = _get_eval_set(project, sid)
        if not ev_set:
            return Response({'detail': 'Evaluation set not found.'}, status=404)
        return Response(EvaluationCaseSerializer(ev_set.cases.all(), many=True).data)

    def post(self, request, pk, sid):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'Insufficient permissions.'}, status=403)
        ev_set = _get_eval_set(project, sid)
        if not ev_set:
            return Response({'detail': 'Evaluation set not found.'}, status=404)

        # Accept single object or list
        is_bulk = isinstance(request.data, list)
        ser = EvaluationCaseSerializer(data=request.data, many=is_bulk)
        ser.is_valid(raise_exception=True)

        if is_bulk:
            cases = EvaluationCase.objects.bulk_create(
                [EvaluationCase(evaluation_set=ev_set, **item) for item in ser.validated_data]
            )
            return Response(EvaluationCaseSerializer(cases, many=True).data, status=201)
        else:
            case = ser.save(evaluation_set=ev_set)
            return Response(EvaluationCaseSerializer(case).data, status=201)


class EvaluationCaseDetailView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _get_case(self, ev_set: EvaluationSet, cid: int) -> EvaluationCase | None:
        try:
            return ev_set.cases.get(pk=cid)
        except EvaluationCase.DoesNotExist:
            return None

    def patch(self, request, pk, sid, cid):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'Insufficient permissions.'}, status=403)
        ev_set = _get_eval_set(project, sid)
        if not ev_set:
            return Response({'detail': 'Evaluation set not found.'}, status=404)
        case = self._get_case(ev_set, cid)
        if not case:
            return Response({'detail': 'Case not found.'}, status=404)

        ser = EvaluationCaseSerializer(case, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request, pk, sid, cid):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'Insufficient permissions.'}, status=403)
        ev_set = _get_eval_set(project, sid)
        if not ev_set:
            return Response({'detail': 'Evaluation set not found.'}, status=404)
        case = self._get_case(ev_set, cid)
        if not case:
            return Response({'detail': 'Case not found.'}, status=404)
        case.delete()
        return Response(status=204)


# ── Evaluation Runs ───────────────────────────────────────────────────────────

class EvaluationRunListView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk, sid):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        ev_set = _get_eval_set(project, sid)
        if not ev_set:
            return Response({'detail': 'Evaluation set not found.'}, status=404)
        return Response(EvaluationRunListSerializer(ev_set.runs.all(), many=True).data)

    def post(self, request, pk, sid):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'Insufficient permissions.'}, status=403)
        ev_set = _get_eval_set(project, sid)
        if not ev_set:
            return Response({'detail': 'Evaluation set not found.'}, status=404)

        if ev_set.cases.count() == 0:
            return Response({'detail': 'Add at least one case before running evaluation.'}, status=400)

        if ev_set.runs.filter(status__in=['pending', 'running']).exists():
            return Response({'detail': 'An evaluation is already running for this set.'}, status=400)

        run = EvaluationRun.objects.create(
            evaluation_set=ev_set,
            run_by=request.user,
            status=EvaluationRun.Status.PENDING,
        )
        from .tasks import run_evaluation
        run_evaluation.delay(run.id)

        return Response(EvaluationRunListSerializer(run).data, status=201)


class EvaluationRunDetailView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk, sid, rid):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        ev_set = _get_eval_set(project, sid)
        if not ev_set:
            return Response({'detail': 'Evaluation set not found.'}, status=404)
        try:
            run = ev_set.runs.prefetch_related('results__case').get(pk=rid)
        except EvaluationRun.DoesNotExist:
            return Response({'detail': 'Run not found.'}, status=404)
        return Response(EvaluationRunSerializer(run).data)
