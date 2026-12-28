import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Calendar, GraduationCap, Link2, TrendingUp, UserCheck, Users } from 'lucide-react';
import { sessionsApi } from '../../services/sessionsApi';
import { studentsApi } from '../../services/studentsApi';
import { volunteersApi } from '../../services/volunteersApi';
import { attendanceApi } from '../../services/attendanceApi';
import { useAuth } from '../../contexts/AuthContext';
import { Card, CardContent } from '../../components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import {
  SessionAssignmentsManager,
  type StudentWithId,
} from '../../components/assignments/SessionAssignmentsManager';
import { StudentAssignmentsView } from '../../components/assignments/StudentAssignmentsView';
import { StudentProgressView } from '../../components/assignments/StudentProgressView';

export default function AssignmentsPage() {
  const { isAdmin, volunteerId, user } = useAuth();
  const [activeTab, setActiveTab] = useState('session');
  const [selectedSessionId, setSelectedSessionId] = useState('');

  const { data: sessions = [], isLoading: sessionsLoading } = useQuery({
    queryKey: ['sessions-list'],
    queryFn: () => sessionsApi.getAll(),
  });

  useEffect(() => {
    if (sessions.length && !selectedSessionId) {
      setSelectedSessionId(sessions[0].id);
    }
  }, [sessions, selectedSessionId]);

  const { data: volunteers = [] } = useQuery({
    queryKey: ['volunteers'],
    queryFn: () => volunteersApi.getAll(),
  });

  const { data: students = [], isLoading: studentsLoading } = useQuery({
    queryKey: ['students'],
    queryFn: () => studentsApi.getAll() as Promise<StudentWithId[]>,
  });

  const { data: sessionAssignments = [] } = useQuery({
    queryKey: ['session-assignments', selectedSessionId],
    enabled: !!selectedSessionId,
    queryFn: () => attendanceApi.getAssignments(selectedSessionId),
  });

  const activeStudentsCount = students.filter((s) => s.status === 'active').length;

  const ownedVolunteerIds = useMemo(() => {
    const ids = new Set<string>();
    if (volunteerId) ids.add(volunteerId);
    volunteers.forEach((v) => {
      if (
        v.user_id === user?.id ||
        (user?.email && v.email?.toLowerCase() === user.email.toLowerCase())
      ) {
        ids.add(v.id);
      }
    });
    return Array.from(ids);
  }, [volunteerId, volunteers, user?.id, user?.email]);

  const currentVolunteerId = ownedVolunteerIds[0] ?? null;

  const statCards = [
    {
      label: 'Total Sessions',
      value: sessions.length,
      icon: Calendar,
      color: 'text-blue-600 bg-blue-100 dark:bg-blue-900/20',
    },
    {
      label: 'Session Pairings',
      value: sessionAssignments.length,
      icon: Link2,
      color: 'text-indigo-600 bg-indigo-100 dark:bg-indigo-900/20',
    },
    {
      label: 'Volunteers',
      value: volunteers.length,
      icon: Users,
      color: 'text-green-600 bg-green-100 dark:bg-green-900/20',
    },
    {
      label: 'Active Students',
      value: activeStudentsCount,
      icon: GraduationCap,
      color: 'text-amber-600 bg-amber-100 dark:bg-amber-900/20',
    },
  ];

  return (
    <div className="space-y-6 pb-10 animate-fade-in">
      <div>
        <h1 className="text-3xl font-bold bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
          Session Assignments
        </h1>
        <p className="text-muted-foreground mt-1">
          Manage volunteer-to-student mentor pairings across learning sessions.
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statCards.map((stat, i) => (
          <Card key={i} className="border-none shadow-sm bg-card/50 backdrop-blur-sm">
            <CardContent className="p-6 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
                <h3 className="text-2xl font-bold mt-1">{stat.value}</h3>
              </div>
              <div className={`p-3 rounded-xl ${stat.color}`}>
                <stat.icon className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-6">
        <TabsList
          className={
            isAdmin
              ? 'grid w-full grid-cols-3 max-w-[540px]'
              : 'grid w-full grid-cols-2 max-w-[400px]'
          }
        >
          <TabsTrigger value="session" className="gap-2">
            <UserCheck className="w-4 h-4" />
            By Session
          </TabsTrigger>
          <TabsTrigger value="student" className="gap-2">
            <GraduationCap className="w-4 h-4" />
            By Student
          </TabsTrigger>
          {isAdmin && (
            <TabsTrigger value="progress" className="gap-2">
              <TrendingUp className="w-4 h-4" />
              Student Progress
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="session" className="mt-0 focus-visible:ring-0">
          <SessionAssignmentsManager
            sessions={sessions}
            sessionsLoading={sessionsLoading}
            selectedSessionId={selectedSessionId}
            onSelectSession={setSelectedSessionId}
            volunteers={volunteers}
            students={students}
            isAdmin={isAdmin}
            currentVolunteerId={currentVolunteerId}
            ownedVolunteerIds={ownedVolunteerIds}
          />
        </TabsContent>

        <TabsContent value="student" className="mt-0 focus-visible:ring-0">
          <StudentAssignmentsView
            sessions={sessions}
            volunteers={volunteers}
            students={students}
            studentsLoading={studentsLoading}
            isAdmin={isAdmin}
            currentVolunteerId={currentVolunteerId}
            ownedVolunteerIds={ownedVolunteerIds}
          />
        </TabsContent>

        {isAdmin && (
          <TabsContent value="progress" className="mt-0 focus-visible:ring-0">
            <StudentProgressView />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
