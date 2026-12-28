import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GraduationCap, Pencil, Trash2, UserCheck } from 'lucide-react';
import {
  attendanceApi,
  type SessionAssignment,
  type UpdateSessionAssignmentPayload,
} from '../../services/attendanceApi';
import { useToast } from '../../hooks/use-toast';
import { sortByName } from '../../lib/utils';
import type { Session } from '../../types/session';
import type { Volunteer } from '../../types/volunteer';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import {
  AssignmentDetailsCell,
  AssignmentStatusBadge,
  formatAssignedDate,
  formatSessionOptionLabel,
  resolveVolunteerName,
  VolunteerAssignmentCell,
} from './AssignmentCells';
import { DeleteAssignmentDialog } from './DeleteAssignmentDialog';
import { EditAssignmentDialog } from './EditAssignmentDialog';
import { StarRating } from './StarRating';
import type { StudentWithId } from './SessionAssignmentsManager';

interface StudentAssignmentsViewProps {
  sessions: Session[];
  volunteers: Volunteer[];
  students: StudentWithId[];
  studentsLoading: boolean;
  isAdmin: boolean;
  currentVolunteerId: string | null;
  ownedVolunteerIds: string[];
}

/** View and manage mentor assignments for a specific student. */
export function StudentAssignmentsView({
  sessions,
  volunteers,
  students,
  studentsLoading,
  isAdmin,
  currentVolunteerId,
  ownedVolunteerIds,
}: StudentAssignmentsViewProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [assignmentToEdit, setAssignmentToEdit] = useState<SessionAssignment | null>(null);
  const [assignmentToDelete, setAssignmentToDelete] = useState<SessionAssignment | null>(null);

  const canManageAny = isAdmin || !!currentVolunteerId;
  const canManageAssignment = (assignment: SessionAssignment) =>
    isAdmin || ownedVolunteerIds.includes(assignment.volunteer_id);

  const sortedStudents = useMemo(() => sortByName(students, (s) => s.full_name), [students]);

  const sortedVolunteers = useMemo(
    () =>
      sortByName(
        volunteers.filter((v) => v.status !== 'rejected'),
        (v) => v.name || v.full_name,
      ),
    [volunteers],
  );

  useEffect(() => {
    if (sortedStudents.length && !selectedStudentId) {
      setSelectedStudentId(sortedStudents[0].id);
    }
  }, [sortedStudents, selectedStudentId]);

  const { data: assignments = [], isLoading: assignmentsLoading } = useQuery({
    queryKey: ['student-assignments', selectedStudentId],
    enabled: !!selectedStudentId,
    queryFn: () => attendanceApi.getAssignmentsByStudent(selectedStudentId),
  });

  const visibleAssignments = useMemo(
    () =>
      isAdmin ? assignments : assignments.filter((a) => ownedVolunteerIds.includes(a.volunteer_id)),
    [assignments, isAdmin, ownedVolunteerIds],
  );

  const sessionMap = useMemo(() => {
    const map: Record<string, Session> = {};
    sessions.forEach((s) => {
      map[s.id] = s;
    });
    return map;
  }, [sessions]);

  const volunteerMap = useMemo(() => {
    const map: Record<string, Volunteer> = {};
    volunteers.forEach((v) => {
      map[v.id] = v;
    });
    return map;
  }, [volunteers]);

  const selectedStudent = useMemo(
    () => sortedStudents.find((s) => s.id === selectedStudentId) ?? null,
    [sortedStudents, selectedStudentId],
  );

  const getVolunteerName = (assignment: SessionAssignment) =>
    resolveVolunteerName(assignment, volunteerMap);

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateSessionAssignmentPayload }) =>
      attendanceApi.updateAssignment(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['student-assignments', selectedStudentId],
      });
      queryClient.invalidateQueries({ queryKey: ['session-assignments'] });
      queryClient.invalidateQueries({ queryKey: ['student-assignment-progress'] });
      queryClient.invalidateQueries({
        queryKey: ['student-attendance-history'],
      });
      toast({ title: 'Assignment updated' });
      setAssignmentToEdit(null);
    },
    onError: (error) => {
      toast({
        title: 'Failed to update assignment',
        description: (error as Error).message,
        variant: 'destructive',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => attendanceApi.deleteAssignment(id),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['student-assignments', selectedStudentId],
      });
      queryClient.invalidateQueries({ queryKey: ['session-assignments'] });
      queryClient.invalidateQueries({ queryKey: ['student-assignment-progress'] });
      queryClient.invalidateQueries({
        queryKey: ['student-attendance-history'],
      });
      toast({ title: 'Assignment removed' });
      setAssignmentToDelete(null);
    },
    onError: (error) => {
      toast({
        title: 'Failed to remove assignment',
        description: (error as Error).message,
        variant: 'destructive',
      });
    },
  });

  return (
    <div className="space-y-6">
      {/* Student Selector */}
      <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between bg-secondary/30 p-4 rounded-xl border border-border/50">
        <div className="flex items-center gap-4 w-full md:w-auto">
          <div className="p-2 bg-primary/10 rounded-lg text-primary">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="space-y-1 w-full">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Select Student
            </label>
            <Select
              value={selectedStudentId}
              onValueChange={setSelectedStudentId}
              disabled={studentsLoading || !sortedStudents.length}
            >
              <SelectTrigger className="w-full md:w-[320px] bg-background">
                <SelectValue
                  placeholder={studentsLoading ? 'Loading students...' : 'Select a student'}
                />
              </SelectTrigger>
              <SelectContent>
                {sortedStudents.map((student) => (
                  <SelectItem key={student.id} value={student.id}>
                    {student.full_name}
                    {student.roll_number ? ` (${student.roll_number})` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Student Assignments Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-4">
          <div className="flex items-center gap-2">
            <CardTitle className="text-lg">
              {selectedStudent
                ? `Assignments for ${selectedStudent.full_name}`
                : 'Student Assignments'}
            </CardTitle>
            <Badge variant="secondary" className="font-mono">
              {visibleAssignments.length}
            </Badge>
          </div>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-1 overflow-hidden w-full rounded-md border border-border">
            <div className="overflow-x-auto w-full">
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Session</TableHead>
                    <TableHead>Assigned Volunteer</TableHead>
                    <TableHead className="hidden lg:table-cell">Subject &amp; Topic</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Rating</TableHead>
                    <TableHead className="hidden md:table-cell">Assigned On</TableHead>
                    {canManageAny && <TableHead className="text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assignmentsLoading ? (
                    <TableRow>
                      <TableCell
                        colSpan={canManageAny ? 7 : 6}
                        className="text-center py-8 text-muted-foreground animate-pulse"
                      >
                        Loading student assignments...
                      </TableCell>
                    </TableRow>
                  ) : !selectedStudentId ? (
                    <TableRow>
                      <TableCell
                        colSpan={canManageAny ? 7 : 6}
                        className="text-center py-8 text-muted-foreground"
                      >
                        Select a student to view their mentor assignments.
                      </TableCell>
                    </TableRow>
                  ) : visibleAssignments.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={canManageAny ? 7 : 6}
                        className="text-center py-10 text-muted-foreground"
                      >
                        <div className="flex flex-col items-center justify-center gap-2">
                          <UserCheck className="w-8 h-8 opacity-40" />
                          <p className="font-medium text-foreground">No assignments found</p>
                          <p className="text-xs">
                            {isAdmin
                              ? 'This student has no volunteer assignments recorded.'
                              : 'You have no assignments recorded for this student.'}
                          </p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    visibleAssignments.map((assignment) => {
                      const session = assignment.session_id
                        ? sessionMap[assignment.session_id]
                        : undefined;
                      const volunteer = volunteerMap[assignment.volunteer_id];
                      const volunteerName = getVolunteerName(assignment);
                      const sessionLabel = session
                        ? formatSessionOptionLabel(session)
                        : assignment.sessions?.title
                          ? `${formatAssignedDate(assignment.session_date)} • ${assignment.sessions.title}`
                          : formatAssignedDate(assignment.session_date);

                      return (
                        <TableRow
                          key={assignment.id}
                          className="hover:bg-muted/30 transition-colors"
                        >
                          <TableCell>
                            <div>
                              <p className="font-medium text-sm">{sessionLabel}</p>
                              {(session?.location || assignment.sessions?.location) && (
                                <p className="text-xs text-muted-foreground">
                                  {session?.location || assignment.sessions?.location}
                                </p>
                              )}
                            </div>
                          </TableCell>

                          <TableCell>
                            <VolunteerAssignmentCell name={volunteerName} volunteer={volunteer} />
                          </TableCell>

                          <TableCell className="hidden lg:table-cell">
                            <AssignmentDetailsCell assignment={assignment} />
                          </TableCell>

                          <TableCell>
                            <AssignmentStatusBadge status={assignment.status} />
                          </TableCell>

                          <TableCell>
                            <StarRating
                              value={assignment.rating ?? null}
                              readonly={!canManageAssignment(assignment)}
                              disabled={updateMutation.isPending}
                              size="sm"
                              onChange={(rating) =>
                                updateMutation.mutate({
                                  id: assignment.id,
                                  payload: { rating },
                                })
                              }
                            />
                          </TableCell>

                          <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                            {formatAssignedDate(assignment.created_at)}
                          </TableCell>

                          {canManageAny && (
                            <TableCell className="text-right">
                              {canManageAssignment(assignment) && (
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    title="Edit Assignment"
                                    disabled={updateMutation.isPending || deleteMutation.isPending}
                                    onClick={() => setAssignmentToEdit(assignment)}
                                  >
                                    <Pencil className="w-4 h-4 text-muted-foreground hover:text-foreground" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                    title="Remove Assignment"
                                    disabled={updateMutation.isPending || deleteMutation.isPending}
                                    onClick={() => setAssignmentToDelete(assignment)}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                </div>
                              )}
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>

      <EditAssignmentDialog
        assignment={assignmentToEdit}
        studentName={selectedStudent?.full_name || 'this student'}
        volunteers={sortedVolunteers}
        isAdmin={isAdmin}
        isSaving={updateMutation.isPending}
        onOpenChange={(open) => {
          if (!open) setAssignmentToEdit(null);
        }}
        onSave={(id, payload) => updateMutation.mutate({ id, payload })}
      />

      <DeleteAssignmentDialog
        open={!!assignmentToDelete}
        onOpenChange={(open) => {
          if (!open) setAssignmentToDelete(null);
        }}
        volunteerName={assignmentToDelete ? getVolunteerName(assignmentToDelete) : ''}
        studentName={selectedStudent?.full_name || 'this student'}
        isDeleting={deleteMutation.isPending}
        onConfirm={() => {
          if (assignmentToDelete) {
            deleteMutation.mutate(assignmentToDelete.id);
          }
        }}
      />
    </div>
  );
}
