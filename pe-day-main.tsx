export default async function(req: Request): Promise<Response> {
  const CANVAS_CALENDAR_URL = Deno.env.get("CANVAS_CALENDAR_URL");
  const SEARCH_TEXT = "PE Day";

  function parseICS(icsText: string) {
    const events = [];
    const lines = icsText.split('\n');
    let currentEvent = null;

    for (let line of lines) {
      line = line.trim();

      if (line === 'BEGIN:VEVENT') {
        currentEvent = {};
      } else if (line === 'END:VEVENT' && currentEvent) {
        events.push(currentEvent);
        currentEvent = null;
      } else if (currentEvent && line.includes(':')) {
        const [key, ...valueParts] = line.split(':');
        const value = valueParts.join(':');

        if (key === 'SUMMARY') {
          currentEvent.summary = value;
        } else if (key.startsWith('DTSTART')) {
          currentEvent.start = value;
        } else if (key === 'LOCATION') {
          currentEvent.location = value;
        } else if (key === 'DESCRIPTION') {
          currentEvent.description = value;
        }
      }
    }

    return events;
  }

  function parseAndFormatDate(dateStr: string): string {
    let date;
    if (dateStr.includes('T')) {
      date = new Date(dateStr.split('T')[0] + 'T00:00:00');
    } else {
      const year = parseInt(dateStr.substring(0, 4));
      const month = parseInt(dateStr.substring(4, 6)) - 1;
      const day = parseInt(dateStr.substring(6, 8));
      date = new Date(year, month, day);
    }

    return date.toISOString().split('T')[0].replace(/-/g, '');
  }

  function getNextDay(dateStr: string): string {
    const date = new Date(dateStr.substring(0, 4) + '-' + dateStr.substring(4, 6) + '-' + dateStr.substring(6, 8));
    date.setDate(date.getDate() + 1);
    return date.toISOString().split('T')[0].replace(/-/g, '');
  }

  async function fetchFilteredEvents() {
    if (!CANVAS_CALENDAR_URL) {
      throw new Error("CANVAS_CALENDAR_URL environment variable not set");
    }

    try {
      const response = await fetch(CANVAS_CALENDAR_URL);
      const icsText = await response.text();
      const events = parseICS(icsText);

      return events
        .filter(event => event.summary && event.summary.includes(SEARCH_TEXT))
        .map(event => {
          const startDate = parseAndFormatDate(event.start);
          const endDate = getNextDay(startDate);

          return {
            start: startDate,
            end: endDate,
            summary: "Ash PE Day",
            location: event.location || "",
            description: event.description || "",
          };
        });
    } catch (error) {
      console.error("Error fetching ICS data:", error);
      return [];
    }
  }

  const url = new URL(req.url);

  try {
    const events = await fetchFilteredEvents();

    if (url.pathname === "/pe-day.ics") {
      let icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Ash PE Day Calendar//EN
`;

      events.forEach((event) => {
        icsContent += `BEGIN:VEVENT
SUMMARY:${event.summary}
DTSTART;VALUE=DATE:${event.start}
DTEND;VALUE=DATE:${event.end}
`;
        if (event.location) {
          icsContent += `LOCATION:${event.location}
`;
        }
        if (event.description) {
          icsContent += `DESCRIPTION:${event.description}
`;
        }
        icsContent += `END:VEVENT
`;
      });

      icsContent += `END:VCALENDAR`;

      return new Response(icsContent, {
        headers: { "Content-Type": "text/calendar" }
      });
    }

    return new Response(JSON.stringify(events, null, 2), {
      headers: { "Content-Type": "application/json" }
    });

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
