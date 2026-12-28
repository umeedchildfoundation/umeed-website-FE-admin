import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar as CalendarIcon,
  Loader2,
  Pencil,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  attendanceApi,
  createAssignmentsForVolunteer,
  type SessionAssignment,
  type UpdateSessionAssignmentPayload,
} from '../../services/attendanceApi';
import { useToast } from '../../hooks/use-toast';
import { sortByName } from '../../lib/utils';
import type { Session } from '../../types/session';
import type { Student } from '../../types/student';
import type { Volunteer } from '../../types/volunteer';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Checkbox } from '../ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { ScrollArea } from '../ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import { Textarea } from '../ui/textarea';
import {
  ASSIGNMENT_STATUS_OPTIONS,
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

export type StudentWithId = Student & { id: string; image_url?: string };

interface SessionAssignmentsManagerProps {
  sessions: Session[];
  sessionsLoading: boolean;
  selectedSessionId: string;
  onSelectSession: (sessionId: string) => void;
  volunteers: Volunteer[];
  students: StudentWithId[];
  isAdmin: boolean;
  currentVolunteerId: string | null;
  ownedVolunteerIds: string[];
}

/** Manage volunteer-to-student assignments for a selected session. */
export function SessionAssignmentsManager({
  sessions,
  sessionsLoading,
  selectedSessionId,
  onSelectSession,
  volunteers,
  students,
  isAdmin,
  currentVolunteerId,
  ownedVolunteerIds,
}: SessionAssignmentsManagerProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [formSessionId, setFormSessionId] = useState('');
  const [formVolunteerId, setFormVolunteerId] = useState('');
  const [formStudentIds, setFormStudentIds] = useState<string[]>([]);
  const [formSubject, setFormSubject] = useState('');
  const [formTopic, setFormTopic] = useState('');
  const [formStatus, setFormStatus] = useState('assigned');
  const [formRating, setFormRating] = useState<number | null>(null);
  const [formNotes, setFormNotes] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [assignmentToEdit, setAssignmentToEdit] = useState<SessionAssignment | null>(null);
  const [assignmentToDelete, setAssignmentToDelete] = useState<SessionAssignment | null>(null);

  const { data: assignments = [], isLoading: assignmentsLoading } = useQuery({
    queryKey: ['session-assignments', selectedSessionId],
    enabled: !!selectedSessionId,
    queryFn: () => attendanceApi.getAssignments(selectedSessionId),
  });

  const { data: modalSessionAssignments = [] } = useQuery({
    queryKey: ['session-assignments', formSessionId],
    enabled: isCreateOpen && !!formSessionId,
    queryFn: () => attendanceApi.getAssignments(formSessionId),
  });

  const volunteerMap = useMemo(() => {
    const map: Record<string, Volunteer> = {};
    volunteers.forEach((v) => {
      map[v.id] = v;
    });
    return map;
  }, [volunteers]);

  const studentMap = useMemo(() => {
    const map: Record<string, StudentWithId> = {};
    students.forEach((s) => {
      map[s.id] = s;
    });
    return map;
  }, [students]);

  const sortedVolunteers = useMemo(
    () =>
      sortByName(
        volunteers.filter((v) => v.status !== 'rejected'),
        (v) => v.name || v.full_name,
      ),
    [volunteers],
  );

  const canAssign = isAdmin || !!currentVolunteerId;
  const canManageAssignment = (assignment: SessionAssignment) =>
    isAdmin || ownedVolunteerIds.includes(assignment.volunteer_id);

  const modalVolunteers = useMemo(() => {
    if (isAdmin) return sortedVolunteers;
    if (!currentVolunteerId) return [];
    return sortedVolunteers.filter((v) => v.id === currentVolunteerId);
  }, [isAdmin, sortedVolunteers, currentVolunteerId]);

  const sortedStudents = useMemo(() => sortByName(students, (s) => s.full_name), [students]);

  const alreadyAssignedStudentIds = useMemo(() => {
    const ids = new Set<string>();
    // student_assignments allows one assignment per student per session date
    modalSessionAssignments.forEach((a) => {
      ids.add(a.student_id);
    });
    return ids;
  }, [modalSessionAssignments]);

  const filteredModalStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return sortedStudents;
    return sortedStudents.filter(
      (s) =>
        s.full_name.toLowerCase().includes(q) ||
        (s.roll_number && s.roll_number.toLowerCase().includes(q)),
    );
  }, [sortedStudents, studentSearch]);

  const availableFilteredStudentIds = useMemo(
    () =>
      filteredModalStudents.filter((s) => !alreadyAssignedStudentIds.has(s.id)).map((s) => s.id),
    [filteredModalStudents, alreadyAssignedStudentIds],
  );

  const handleModalVolunteerChange = (volunteerId: string) => {
    setFormVolunteerId(volunteerId);
    setFormStudentIds((prev) => prev.filter((id) => !alreadyAssignedStudentIds.has(id)));
  };

  const toggleStudentSelection = (studentId: string) => {
    if (alreadyAssignedStudentIds.has(studentId)) return;
    setFormStudentIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId],
    );
  };

  const selectAllAvailableStudents = () => {
    setFormStudentIds((prev) => {
      const next = new Set(prev);
      availableFilteredStudentIds.forEach((id) => next.add(id));
      return Array.from(next);
    });
  };

  const getVolunteerName = (assignment: SessionAssignment) =>
    resolveVolunteerName(assignment, volunteerMap);

  const getStudentName = (assignment: SessionAssignment) =>
    studentMap[assignment.student_id]?.full_name ||
    assignment.student?.full_name ||
    'Unknown Student';

  const filteredAssignments = useMemo(() => {
    const scoped = isAdmin
      ? assignments
      : assignments.filter((item) => ownedVolunteerIds.includes(item.volunteer_id));
    const q = searchTerm.trim().toLowerCase();
    const list = q
      ? scoped.filter((item) => {
          const volName = getVolunteerName(item).toLowerCase();
          const stuName = getStudentName(item).toLowerCase();
          const subject = (item.subject || '').toLowerCase();
          const topic = (item.topic || '').toLowerCase();
          return (
            volName.includes(q) || stuName.includes(q) || subject.includes(q) || topic.includes(q)
          );
        })
      : scoped;
    return sortByName(list, (item) => getVolunteerName(item));
  }, [assignments, searchTerm, volunteerMap, studentMap, isAdmin, ownedVolunteerIds]);

  const createMutation = useMutation({
    mutationFn: async () => {
      const targetVolunteerId = isAdmin ? formVolunteerId : currentVolunteerId || '';
      if (!formSessionId || !targetVolunteerId || !formStudentIds.length) {
        throw new Error('Please select a session, a volunteer, and at least one student.');
      }
      return createAssignmentsForVolunteer(formSessionId, targetVolunteerId, formStudentIds, {
        subject: formSubject.trim() || undefined,
        topic: formTopic.trim() || undefined,
        notes: formNotes.trim() || undefined,
        status: formStatus || 'assigned',
        rating: formRating,
      });
    },
    onSuccess: ({ created, skipped, failed }) => {
      queryClient.invalidateQueries({
        queryKey: ['session-assignments', formSessionId],
      });
      queryClient.invalidateQueries({ queryKey: ['student-assignments'] });
      queryClient.invalidateQueries({ queryKey: ['student-assignment-progress'] });
      queryClient.invalidateQueries({
        queryKey: ['student-attendance-history'],
      });
      if (created > 0) {
        queryClient.invalidateQueries({ queryKey: ['existing-attendance'] });
        queryClient.invalidateQueries({ queryKey: ['attendance-page-stats'] });
        queryClient.invalidateQueries({ queryKey: ['session-attendance'] });
        queryClient.invalidateQueries({ queryKey: ['my-volunteer-attendance'] });
        queryClient.invalidateQueries({ queryKey: ['volunteers'] });
        queryClient.invalidateQueries({
          queryKey: ['volunteer-dashboard-stats'],
        });
      }

      const details: string[] = [];
      if (created > 0) {
        details.push(`Assigned ${created} student${created === 1 ? '' : 's'}`);
        details.push('Attendance marked present');
      }
      if (skipped > 0) {
        details.push(`${skipped} already assigned`);
      }
      if (failed > 0) {
        details.push(`${failed} failed`);
      }

      toast({
        title:
          failed > 0
            ? 'Assignments partially created'
            : created > 0
              ? 'Assignments created'
              : 'No new assignments created',
        description: details.join(' • '),
        variant: failed > 0 ? 'destructive' : 'default',
      });

      if (failed === 0) {
        setIsCreateOpen(false);
        setFormVolunteerId('');
        setFormStudentIds([]);
        setFormSubject('');
        setFormTopic('');
        setFormStatus('assigned');
        setFormRating(null);
        setFormNotes('');
        setStudentSearch('');
      }
    },
    onError: (error) => {
      toast({
        title: 'Failed to assign volunteer',
        description: (error as Error).message,
        variant: 'destructive',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateSessionAssignmentPayload }) =>
      attendanceApi.updateAssignment(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['session-assignments', selectedSessionId],
      });
      queryClient.invalidateQueries({ queryKey: ['student-assignments'] });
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
        queryKey: ['session-assignments', selectedSessionId],
      });
      queryClient.invalidateQueries({ queryKey: ['student-assignments'] });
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

  const openCreateModal = () => {
    setFormSessionId(selectedSessionId);
    setFormVolunteerId(isAdmin ? '' : currentVolunteerId || '');
    setFormStudentIds([]);
    setFormSubject('');
    setFormTopic('');
    setFormStatus('assigned');
    setFormRating(null);
    setFormNotes('');
    setStudentSearch('');
    setIsCreateOpen(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="space-y-6">
      {/* Session Selector & Create Action */}
      <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between bg-secondary/30 p-4 rounded-xl border border-border/50">
        <div className="flex items-center gap-4 w-full md:w-auto">
          <div className="p-2 bg-primary/10 rounded-lg text-primary">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div className="space-y-1 w-full">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Select Session
            </label>
            <Select
              value={selectedSessionId}
              onValueChange={onSelectSession}
              disabled={sessionsLoading || !sessions.length}
            >
              <SelectTrigger className="w-full md:w-[320px] bg-background">
                <SelectValue
                  placeholder={sessionsLoading ? 'Loading sessions...' : 'Select a session'}
                />
              </SelectTrigger>
              <SelectContent>
                {sessions.map((session) => (
                  <SelectItem key={session.id} value={session.id}>
                    {formatSessionOptionLabel(session)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {canAssign && (
          <Button
            onClick={openCreateModal}
            disabled={!selectedSessionId}
            className="w-full md:w-auto gap-2"
          >
            <UserPlus className="w-4 h-4" />
            {isAdmin ? 'Assign Volunteer' : 'Assign Students'}
          </Button>
        )}
      </div>

      {/* Assignments List Card */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
          <div className="flex items-center gap-2">
            <CardTitle className="text-lg">Session Assignments</CardTitle>
            <Badge variant="secondary" className="font-mono">
              {filteredAssignments.length}
            </Badge>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search volunteer, student, subject..."
              className="pl-9 h-10"
            />
          </div>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-1 overflow-hidden w-full rounded-md border border-border">
            <div className="overflow-x-auto w-full">
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Volunteer</TableHead>
                    <TableHead>Assigned Student</TableHead>
                    <TableHead className="hidden lg:table-cell">Subject &amp; Topic</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Rating</TableHead>
                    <TableHead className="hidden md:table-cell">Assigned On</TableHead>
                    {canAssign && <TableHead className="text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assignmentsLoading ? (
                    <TableRow>
                      <TableCell
                        colSpan={canAssign ? 7 : 6}
                        className="text-center py-8 text-muted-foreground animate-pulse"
                      >
                        Loading assignments...
                      </TableCell>
                    </TableRow>
                  ) : !selectedSessionId ? (
                    <TableRow>
                      <TableCell
                        colSpan={canAssign ? 7 : 6}
                        className="text-center py-8 text-muted-foreground"
                      >
                        Select a session to view assignments.
                      </TableCell>
                    </TableRow>
                  ) : filteredAssignments.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={canAssign ? 7 : 6}
                        className="text-center py-10 text-muted-foreground"
                      >
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Users className="w-8 h-8 opacity-40" />
                          <p className="font-medium text-foreground">No assignments found</p>
                          <p className="text-xs">
                            {searchTerm
                              ? 'Try adjusting your search query.'
                              : isAdmin
                                ? 'Click "Assign Volunteer" to pair a volunteer with a student for this session.'
                                : canAssign
                                  ? 'Click "Assign Students" to assign students to yourself for this session.'
                                  : 'No volunteers have been assigned to students for this session yet.'}
                          </p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredAssignments.map((assignment) => {
                      const volunteer = volunteerMap[assignment.volunteer_id];
                      const student = studentMap[assignment.student_id];
                      const volunteerName = getVolunteerName(assignment);
                      const studentName = getStudentName(assignment);

                      return (
                        <TableRow
                          key={assignment.id}
                          className="hover:bg-muted/30 transition-colors"
                        >
                          <TableCell>
                            <VolunteerAssignmentCell name={volunteerName} volunteer={volunteer} />
                          </TableCell>

                          <TableCell>
                            <div className="flex items-center gap-3">
                              <Avatar className="h-9 w-9 border">
                                <AvatarImage
                                  src={student?.image_url || ''}
                                  alt={studentName}
                                  className="object-cover"
                                />
                                <AvatarFallback className="bg-secondary text-secondary-foreground font-semibold text-xs">
                                  {studentName.substring(0, 2).toUpperCase()}
                                </AvatarFallback>
                              </Avatar>
                              <div>
                                <p className="font-medium text-sm">{studentName}</p>
                                {(student?.roll_number || student?.class_grade) && (
                                  <p className="text-xs text-muted-foreground">
                                    {[
                                      student.roll_number,
                                      student.class_grade ? `Class ${student.class_grade}` : null,
                                    ]
                                      .filter(Boolean)
                                      .join(' • ')}
                                  </p>
                                )}
                              </div>
                            </div>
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

                          {canAssign && (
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

      {/* Create Assignment Dialog */}
      <Dialog
        open={isCreateOpen}
        onOpenChange={(open) => {
          if (!open && createMutation.isPending) return;
          setIsCreateOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-[540px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {isAdmin ? 'Assign Volunteer to Students' : 'Assign Students to Yourself'}
            </DialogTitle>
            <DialogDescription>
              {isAdmin
                ? 'Pair one volunteer mentor with one or more students for a learning session.'
                : 'Select one or more students to mentor during this learning session.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="assignment-session">Session *</Label>
              <Select
                value={formSessionId}
                onValueChange={(value) => {
                  setFormSessionId(value);
                  setFormStudentIds([]);
                }}
              >
                <SelectTrigger id="assignment-session">
                  <SelectValue placeholder="Select a session" />
                </SelectTrigger>
                <SelectContent>
                  {sessions.map((session) => (
                    <SelectItem key={session.id} value={session.id}>
                      {formatSessionOptionLabel(session)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="assignment-volunteer">Volunteer *</Label>
              <Select
                value={isAdmin ? formVolunteerId : currentVolunteerId || formVolunteerId}
                onValueChange={handleModalVolunteerChange}
                disabled={!isAdmin}
              >
                <SelectTrigger id="assignment-volunteer">
                  <SelectValue placeholder="Select a volunteer" />
                </SelectTrigger>
                <SelectContent>
                  {modalVolunteers.length > 0 ? (
                    modalVolunteers.map((volunteer) => (
                      <SelectItem key={volunteer.id} value={volunteer.id}>
                        {volunteer.name || volunteer.full_name}
                        {volunteer.volunteer_id ? ` (${volunteer.volunteer_id})` : ''}
                      </SelectItem>
                    ))
                  ) : !isAdmin && currentVolunteerId ? (
                    <SelectItem value={currentVolunteerId}>Yourself</SelectItem>
                  ) : null}
                </SelectContent>
              </Select>
              {!isAdmin && (
                <p className="text-xs text-muted-foreground">
                  You can only assign students to yourself.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Label>Students *</Label>
                  <Badge variant="secondary" className="font-mono text-xs">
                    {formStudentIds.length} selected
                  </Badge>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    disabled={!availableFilteredStudentIds.length}
                    onClick={selectAllAvailableStudents}
                  >
                    Select all
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    disabled={!formStudentIds.length}
                    onClick={() => setFormStudentIds([])}
                  >
                    Clear
                  </Button>
                </div>
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search students by name or roll number..."
                  className="pl-9 h-9"
                />
              </div>

              <ScrollArea className="h-52 rounded-md border border-border bg-background p-2">
                {filteredModalStudents.length === 0 ? (
                  <div className="py-8 text-center text-sm text-muted-foreground">
                    No students match your search.
                  </div>
                ) : (
                  <div className="space-y-1">
                    {filteredModalStudents.map((student) => {
                      const isAlreadyAssigned = alreadyAssignedStudentIds.has(student.id);
                      const isChecked = formStudentIds.includes(student.id);

                      return (
                        <label
                          key={student.id}
                          className={`flex items-center justify-between gap-3 rounded-md px-2.5 py-2 text-sm transition-colors ${
                            isAlreadyAssigned
                              ? 'opacity-60 cursor-not-allowed bg-muted/30'
                              : isChecked
                                ? 'bg-primary/10 cursor-pointer'
                                : 'hover:bg-muted/50 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Checkbox
                              checked={isChecked || isAlreadyAssigned}
                              disabled={isAlreadyAssigned}
                              onCheckedChange={() => toggleStudentSelection(student.id)}
                            />
                            <div className="min-w-0">
                              <p className="font-medium truncate">{student.full_name}</p>
                              {(student.roll_number || student.class_grade) && (
                                <p className="text-xs text-muted-foreground truncate">
                                  {[
                                    student.roll_number,
                                    student.class_grade ? `Class ${student.class_grade}` : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' • ')}
                                </p>
                              )}
                            </div>
                          </div>

                          {isAlreadyAssigned && (
                            <Badge variant="outline" className="text-[10px] shrink-0">
                              Already assigned
                            </Badge>
                          )}
                        </label>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="assignment-subject">Subject</Label>
                <Input
                  id="assignment-subject"
                  value={formSubject}
                  onChange={(e) => setFormSubject(e.target.value)}
                  placeholder="e.g. Mathematics"
                  maxLength={100}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="assignment-status">Status</Label>
                <Select value={formStatus} onValueChange={setFormStatus}>
                  <SelectTrigger id="assignment-status">
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    {ASSIGNMENT_STATUS_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="assignment-topic">Topic</Label>
              <Input
                id="assignment-topic"
                value={formTopic}
                onChange={(e) => setFormTopic(e.target.value)}
                placeholder="e.g. Fractions & Decimals"
                maxLength={255}
              />
            </div>

            <div className="space-y-2">
              <Label>Student Rating (out of 5)</Label>
              <div className="flex items-center justify-between rounded-md border border-input bg-background px-3 py-2">
                <StarRating value={formRating} onChange={setFormRating} showValue />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="assignment-notes">Notes</Label>
              <Textarea
                id="assignment-notes"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Optional instructions or progress notes..."
                rows={2}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateOpen(false)}
                disabled={createMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  createMutation.isPending ||
                  !formSessionId ||
                  !formVolunteerId ||
                  formStudentIds.length === 0
                }
              >
                {createMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Assigning...
                  </>
                ) : formStudentIds.length > 1 ? (
                  `Assign ${formStudentIds.length} Students`
                ) : (
                  'Create Assignment'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Assignment Dialog */}
      <EditAssignmentDialog
        assignment={assignmentToEdit}
        studentName={assignmentToEdit ? getStudentName(assignmentToEdit) : 'this student'}
        volunteers={sortedVolunteers}
        isAdmin={isAdmin}
        isSaving={updateMutation.isPending}
        onOpenChange={(open) => {
          if (!open) setAssignmentToEdit(null);
        }}
        onSave={(id, payload) => updateMutation.mutate({ id, payload })}
      />

      {/* Delete Confirmation Dialog */}
      <DeleteAssignmentDialog
        open={!!assignmentToDelete}
        onOpenChange={(open) => {
          if (!open) setAssignmentToDelete(null);
        }}
        volunteerName={assignmentToDelete ? getVolunteerName(assignmentToDelete) : ''}
        studentName={assignmentToDelete ? getStudentName(assignmentToDelete) : ''}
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
