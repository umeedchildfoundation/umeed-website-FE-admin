import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type {
  SessionAssignment,
  UpdateSessionAssignmentPayload,
} from '../../services/attendanceApi';
import type { Volunteer } from '../../types/volunteer';
import { Button } from '../ui/button';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Textarea } from '../ui/textarea';
import { ASSIGNMENT_STATUS_OPTIONS } from './AssignmentCells';
import { StarRating } from './StarRating';

interface EditAssignmentDialogProps {
  assignment: SessionAssignment | null;
  studentName: string;
  volunteers: Volunteer[];
  isAdmin?: boolean;
  isSaving: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (id: string, payload: UpdateSessionAssignmentPayload) => void;
}

/** Modal dialog for editing an existing student_assignments record. */
export function EditAssignmentDialog({
  assignment,
  studentName,
  volunteers,
  isAdmin = true,
  isSaving,
  onOpenChange,
  onSave,
}: EditAssignmentDialogProps) {
  const [volunteerId, setVolunteerId] = useState('');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [status, setStatus] = useState('assigned');
  const [rating, setRating] = useState<number | null>(null);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!assignment) return;
    setVolunteerId(assignment.volunteer_id);
    setSubject(assignment.subject || '');
    setTopic(assignment.topic || '');
    setStatus(assignment.status || 'assigned');
    setRating(assignment.rating ?? null);
    setNotes(assignment.notes || '');
  }, [assignment]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignment) return;
    onSave(assignment.id, {
      ...(isAdmin ? { volunteer_id: volunteerId } : {}),
      subject: subject.trim() || null,
      topic: topic.trim() || null,
      status,
      rating,
      notes: notes.trim() || null,
    });
  };

  return (
    <Dialog
      open={!!assignment}
      onOpenChange={(open) => {
        if (!open && isSaving) return;
        onOpenChange(open);
      }}
    >
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Edit Assignment</DialogTitle>
          <DialogDescription>
            Update mentor and study details for{' '}
            <span className="font-medium text-foreground">{studentName}</span>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-assignment-volunteer">Volunteer *</Label>
            <Select value={volunteerId} onValueChange={setVolunteerId} disabled={!isAdmin}>
              <SelectTrigger id="edit-assignment-volunteer">
                <SelectValue placeholder="Select a volunteer" />
              </SelectTrigger>
              <SelectContent>
                {volunteers.map((volunteer) => (
                  <SelectItem key={volunteer.id} value={volunteer.id}>
                    {volunteer.name || volunteer.full_name}
                    {volunteer.volunteer_id ? ` (${volunteer.volunteer_id})` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!isAdmin && (
              <p className="text-xs text-muted-foreground">
                Volunteers can only assign students to themselves.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="edit-assignment-subject">Subject</Label>
              <Input
                id="edit-assignment-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Mathematics"
                maxLength={100}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-assignment-status">Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger id="edit-assignment-status">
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
            <Label htmlFor="edit-assignment-topic">Topic</Label>
            <Input
              id="edit-assignment-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Fractions & Decimals"
              maxLength={255}
            />
          </div>

          <div className="space-y-2">
            <Label>Student Rating (out of 5)</Label>
            <div className="flex items-center justify-between rounded-md border border-input bg-background px-3 py-2">
              <StarRating value={rating} onChange={setRating} showValue />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-assignment-notes">Notes</Label>
            <Textarea
              id="edit-assignment-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Progress notes or instructions..."
              rows={3}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving || !volunteerId}>
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Changes'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
